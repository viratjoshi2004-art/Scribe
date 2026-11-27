const BANNED_WORDS = new Set([
  'asshole',
  'bastard',
  'bitch',
  'bullshit',
  'clickbait',
  'crap',
  'damn',
  'dick',
  'dumbass',
  'fake',
  'fraud',
  'fuck',
  'fucking',
  'idiot',
  'jerk',
  'moron',
  'motherfucker',
  'phishing',
  'piss',
  'prick',
  'scam',
  'scumbag',
  'shit',
  'shitty',
  'spam',
  'stupid',
  'whore',
])

const ROOT_PROFANITY_WORDS = [
  'asshole',
  'bitch',
  'bullshit',
  'dick',
  'fuck',
  'shit',
]

export function checkReviewContent(text) {
  const normalizedText = String(text ?? '')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, '')
  const words = normalizedText.split(/\s+/)

  return (
    words.some((word) => BANNED_WORDS.has(word)) ||
    ROOT_PROFANITY_WORDS.some((root) => normalizedText.includes(root))
  )
}
