import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

// 경계 규칙은 chagok-docs/CONVENTIONS.md 7장이 원본이다. 바꾸려면 거기부터.
const FEATURE_PATTERNS = [
  { group: ['@/pages/*'], message: 'features는 pages를 import하지 않습니다' },
  { group: ['@/features/*'], message: '다른 feature가 필요하면 pages에서 조합하세요 (같은 feature 안은 상대 경로)' },
]
const MOCKS_PATTERN = { group: ['**/mocks/**', '**/mocks'], message: 'Mock은 api.ts에서만 고릅니다 (CONVENTIONS 7장 Mock)' }

export default tseslint.config(
  // .claude/worktrees: 에이전트 작업 사본(커밋 대상 아님)이 로컬에만 생겨 린트가 다른 사본까지 읽지 않게 뺀다(#306)
  { ignores: ['dist', 'test-results', 'playwright-report', 'blob-report', '.claude/**'] },
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['src/shared/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [
      { group: ['@/features/*', '@/pages/*'], message: 'shared는 features·pages를 import하지 않습니다' },
    ] }] },
  },
  {
    files: ['src/features/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [...FEATURE_PATTERNS] }] },
  },
  // Mock은 api.ts에서만 고른다 (CONVENTIONS 7장 「Mock」). 화면 쪽의 정적 import를 막는다(동적 import()는 막지 않음).
  // flat config는 같은 규칙을 나중 설정이 덮어쓰므로 components에는 feature 경계 패턴을 함께 둔다.
  {
    files: ['src/pages/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [MOCKS_PATTERN] }] },
  },
  {
    files: ['src/features/*/components/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [...FEATURE_PATTERNS, MOCKS_PATTERN] }] },
  },
  // XSS 방지 (개선가이드 프론트_2 07 보안): HTML 문자열을 DOM에 바로 넣는 길을 막는다. React가 글자를 자동으로 이스케이프하므로
  // 화면은 {값}으로 그리고, HTML을 꼭 그려야 하면 이 규칙을 끄지 말고 팀과 먼저 정한다. preview의 Trusted Types(vite.config.js)가 브라우저에서 한 번 더 막는다
  {
    files: ['src/**/*.{js,jsx,ts,tsx}'],
    ignores: ['src/**/*.test.*', 'src/shared/lib/domTest.js'],
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': ['error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'dangerouslySetInnerHTML은 XSS 위험이 있어 쓰지 않습니다. {값}으로 그리세요' },
        { selector: "AssignmentExpression > MemberExpression.left[property.name=/^(innerHTML|outerHTML)$/]", message: 'innerHTML·outerHTML 대입은 XSS 위험이 있어 쓰지 않습니다. textContent를 쓰세요' },
        { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: 'insertAdjacentHTML은 XSS 위험이 있어 쓰지 않습니다' },
      ],
    },
  },
  {
    files: ['vite.config.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
)
