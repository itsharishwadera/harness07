/**
 * harness07 shares its agent backend with an installed Hermes, whose first-run
 * onboarding opens with a scripted greeting naming "Hermes"
 * (agent/onboarding_text.py::_GREETINGS). The desktop shows that one message
 * under this app's own name; every other assistant message is left untouched.
 */

export const APP_BRAND = 'harness07'

const UPSTREAM_NAME = 'Hermes'

// Mirrors agent/onboarding_text.py::_GREETINGS — only these exact texts are rebranded.
const SCRIPTED_GREETINGS: ReadonlySet<string> = new Set([
  "Hi, I'm Hermes. Let's set things up for you. Then we'll get something cool done.",
  'مرحبًا، أنا Hermes. لنجهّز كل شيء لك، ثم ننجز معًا شيئًا رائعًا.',
  'Hallo, ich bin Hermes. Richten wir alles für Sie ein. Danach machen wir etwas Cooles.',
  'Hola, soy Hermes. Vamos a dejarlo todo listo para ti. Luego haremos algo genial.',
  'Bonjour, je suis Hermes. Configurons tout pour vous. Ensuite, nous ferons quelque chose de génial.',
  'こんにちは、Hermes です。まずはあなたに合わせて設定しましょう。そのあと、何かすごいものを作りましょう。',
  'Привет, я Hermes. Давайте всё настроим под вас. А потом сделаем что-нибудь классное.',
  '你好，我是 Hermes。我们先帮你把一切设置好，然后一起做点很酷的事。',
  '你好，我是 Hermes。我們先幫你把一切設定好，然後一起做點很酷的事。'
])

/** The onboarding greeting under this app's name; any other text is returned unchanged. */
export function brandGreeting(text: string): string {
  return SCRIPTED_GREETINGS.has(text.trim()) ? text.replace(UPSTREAM_NAME, APP_BRAND) : text
}
