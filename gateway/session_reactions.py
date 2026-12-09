"""Desktop's message reactions (``message.react``) and chapter pins (``message.chapter``) on the owner's transcript.

The sidecar handler looked the session up in its own table, which never holds an authority
session, and the ``message.*`` namespace never falls back to it, so every reaction was rolled back
as "Could not react". The write is the same ``SessionDB.set_message_reaction`` (Tapback semantics,
rows of the session's visible resume lineage only), on the conversation's current physical session.
"""
from functools import partial

from gateway.session_busy_controls import authorize
from persistence.core.errors import AuthorityRefusal

_FIELDS = frozenset({'session_id', 'profile', 'row_id', 'newest_role', 'emoji', 'author'})
_CHAPTER_FIELDS = frozenset({'session_id', 'profile', 'row_id', 'newest_role', 'title'})
# A chapter title is a table-of-contents line; the sidecar's ``message.chapter`` caps it the same.
_CHAPTER_TITLE_MAX = 120


def _parse(params):
    row_id, newest_role, emoji = params.get('row_id'), params.get('newest_role'), params.get('emoji')
    author = params.get('author') or 'user'
    if (set(params) - _FIELDS or (row_id is not None and type(row_id) is not int)
            or (row_id is None and newest_role not in {'user', 'assistant'})
            or (emoji is not None and (not isinstance(emoji, str) or not emoji.strip()))
            or author not in {'user', 'agent'}):
        raise AuthorityRefusal('invalid_params')
    return row_id, newest_role, emoji.strip() if emoji else None, author


def _write(store, target, row_id, newest_role, emoji, author):
    if row_id is None:
        row_id = store.messages.latest_row_id(target, role=newest_role)
        if row_id is None:
            return None, None
    reactions = store.messages.set_reaction(target, row_id, emoji, author=author)
    if reactions is None:
        return row_id, None
    return row_id, [{'emoji': r.emoji, 'author': r.author, 'at': r.at, **({'seen': True} if r.seen else {})}
                    for r in reactions]


def _parse_chapter(params):
    row_id, newest_role, title = params.get('row_id'), params.get('newest_role'), params.get('title')
    if (set(params) - _CHAPTER_FIELDS or (row_id is not None and type(row_id) is not int)
            or (row_id is None and newest_role not in {'user', 'assistant'})
            or (title is not None and (not isinstance(title, str) or not title.strip()))):
        raise AuthorityRefusal('invalid_params')
    return row_id, newest_role, ' '.join(title.split())[:_CHAPTER_TITLE_MAX] if title else None


def _write_chapter(store, target, row_id, newest_role, title):
    if row_id is None:
        row_id = store.messages.latest_row_id(target, role=newest_role)
        if row_id is None:
            return None, False
    return row_id, store.messages.set_chapter(target, row_id, title)


async def chapter(connection, ref, params):
    """Pin a reply as a chapter (``title``) or unpin it (null): display metadata only, so the replay never changes."""
    row_id, newest_role, title = _parse_chapter(params)
    authority = connection.authority
    if not ref.session_id or ref.session_id not in authority.sessions:
        raise AuthorityRefusal('not_found')
    authorize(connection, ref, params, 'session:submit')
    from gateway.session_ancillary import physical_target
    from gateway.session_persistence import authority_persistence
    from gateway.session_runtime_workers import tracked_write
    target = physical_target(authority, ref)
    row_id, found = await tracked_write(authority, partial(
        _write_chapter, authority_persistence(authority), target, row_id, newest_role, title))
    if not found:
        raise AuthorityRefusal('not_found')
    return {'row_id': row_id, 'chapter': title}


async def react(connection, ref, params):
    row_id, newest_role, emoji, author = _parse(params)
    authority = connection.authority
    if not ref.session_id or ref.session_id not in authority.sessions:
        raise AuthorityRefusal('not_found')
    authorize(connection, ref, params, 'session:submit')
    from gateway.session_ancillary import physical_target
    from gateway.session_persistence import authority_persistence
    from gateway.session_runtime_workers import tracked_write
    # A reset or compression moves the conversation's rows onto a new physical session; the
    # reaction lineage check runs from that tip, as the sidecar's submit-row target did.
    target = physical_target(authority, ref)
    row_id, reactions = await tracked_write(authority, partial(
        _write, authority_persistence(authority), target, row_id, newest_role, emoji, author))
    if reactions is None:
        raise AuthorityRefusal('not_found')
    return {'row_id': row_id, 'reactions': reactions}
