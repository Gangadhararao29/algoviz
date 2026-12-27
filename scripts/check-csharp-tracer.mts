// End-to-end check for the VS Code extension's C# tracer using the local `dotnet` SDK.
// Run from the repository root:  npx tsx scripts/check-csharp-tracer.mts
import assert from 'node:assert/strict';
import { executeCSharp } from '../algoviz-extension/src/csharp/csharpExecutor';
import { findInputReads } from '../algoviz-extension/webview/input';
import { parseError } from '../algoviz-extension/webview/errors';

const bubbleSort = `using System;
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
`;

const fib = `using System;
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
`;

const stdinProgram = `using System;
class Program
{
    static void Main()
    {
        string name = Console.ReadLine();
        Console.WriteLine("Hi " + name);
    }
}
`;

const broken = `class Program
{
    static void Main()
    {
        int x = "oops";
    }
}
`;

// 1. Bubble Sort trace + sorted final array + console output
{
  const res = await executeCSharp(bubbleSort, { fileName: 'BubbleSort.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.ok(res.timeline.length > 5, 'expected multiple traced steps');
  assert.deepEqual(res.timeline.at(-1)?.variables.nums, [1, 2, 3, 5, 8]);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    '1,2,3,5,8',
  );
  assert.ok(res.timeline.every((s) => s.line > 0 && s.line <= bubbleSort.split('\n').length));
}

// 2. Recursion call stack depth + return value
{
  const res = await executeCSharp(fib, { fileName: 'Fib.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.ok(res.timeline.some((s) => s.callStack.includes('Fib') && s.callStack.length >= 4));
  assert.equal(res.timeline.at(-1)?.variables.ans, 5);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    '5',
  );
}

// 3. Stdin detection + piping
{
  assert.equal(findInputReads(stdinProgram, 'c#').length, 1);
  assert.equal(findInputReads('// Console.ReadLine();\nclass P {}', 'c#').length, 0);
  const res = await executeCSharp(stdinProgram, { stdin: 'AlgoViz\n', fileName: 'Greet.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    'Hi AlgoViz',
  );
}

// 4. Compiler diagnostic parsing maps CS errors to the user's line
{
  const res = await executeCSharp(broken, { fileName: 'Broken.cs' });
  assert.ok(res.error, 'expected compile error');
  const parsed = parseError(res.error!, broken);
  assert.equal(parsed.kind, 'compile');
  assert.equal(parsed.problems[0]?.line, 5);
  assert.match(parsed.problems[0]?.message ?? '', /CS0029/);
}

console.log('Passed all C# extension tracer checks.');
