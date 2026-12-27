import { COMMON_EXPECTATIONS } from '../common/expectations';
import type { TraceFixture } from '../schema';

export const JS_TRACE_FIXTURES: TraceFixture[] = [
  {
    id: 'js/bubble-sort',
    language: 'javascript',
    fileName: 'bubbleSort.js',
    ...COMMON_EXPECTATIONS.bubbleSort,
    source: `const nums = [5, 3, 8, 1, 2];
for (let i = 0; i < nums.length; i++) {
  for (let j = 0; j < nums.length - i - 1; j++) {
    if (nums[j] > nums[j + 1]) {
      const temp = nums[j];
      nums[j] = nums[j + 1];
      nums[j + 1] = temp;
    }
  }
}
console.log(nums.join(','));
`,
  },
  {
    id: 'js/fibonacci',
    language: 'javascript',
    fileName: 'fib.js',
    ...COMMON_EXPECTATIONS.fibonacci,
    expectedCallStackIncludes: 'fib',
    source: `function fib(n) {
  if (n <= 1) return n;
  return fib(n - 1) + fib(n - 2);
}
const ans = fib(5);
console.log(String(ans));
`,
  },
  {
    id: 'js/object-references',
    language: 'javascript',
    fileName: 'refs.js',
    ...COMMON_EXPECTATIONS.objectReferences,
    expectedFinalVars: { result: 42 },
    source: `const node = { val: 10 };
const alias = node;
alias.val = 42;
const result = node.val;
console.log(String(result));
`,
  },
];
