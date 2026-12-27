import { COMMON_EXPECTATIONS } from '../common/expectations';
import type { TraceFixture } from '../schema';

export const CSHARP_TRACE_FIXTURES: TraceFixture[] = [
  {
    id: 'csharp/bubble-sort',
    language: 'csharp',
    fileName: 'BubbleSort.cs',
    ...COMMON_EXPECTATIONS.bubbleSort,
    source: `using System;
class Program
{
    static void Main()
    {
        int[] nums = { 5, 3, 8, 1, 2 };
        for (int i = 0; i < nums.Length; i++)
        {
            for (int j = 0; j < nums.Length - i - 1; j++)
            {
                if (nums[j] > nums[j + 1])
                {
                    int temp = nums[j];
                    nums[j] = nums[j + 1];
                    nums[j + 1] = temp;
                }
            }
        }
        Console.WriteLine(string.Join(",", nums));
    }
}
`,
  },
  {
    id: 'csharp/fibonacci',
    language: 'csharp',
    fileName: 'Fib.cs',
    ...COMMON_EXPECTATIONS.fibonacci,
    expectedCallStackIncludes: 'Fib',
    source: `using System;
class Program
{
    static int Fib(int n)
    {
        if (n <= 1) return n;
        return Fib(n - 1) + Fib(n - 2);
    }

    static void Main()
    {
        int ans = Fib(5);
        Console.WriteLine(ans);
    }
}
`,
  },
  {
    id: 'csharp/object-references',
    language: 'csharp',
    fileName: 'Refs.cs',
    ...COMMON_EXPECTATIONS.objectReferences,
    expectedSharedRefPaths: ['node', 'alias'],
    source: `using System;
class Node { public int val; }
class Program
{
    static void Main()
    {
        Node node = new Node { val = 10 };
        Node alias = node;
        alias.val = 42;
        Console.WriteLine(node.val);
    }
}
`,
  },
  {
    id: 'csharp/compile-error',
    language: 'csharp',
    fileName: 'Broken.cs',
    minSteps: 0,
    expectedErrorSubstring: 'CS0029',
    source: `class Program
{
    static void Main()
    {
        int x = "oops";
    }
}
`,
  },
];
