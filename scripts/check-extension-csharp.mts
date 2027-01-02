// End-to-end check for the VS Code extension's C# tracer using the local `dotnet` SDK.
// Run from the repository root:  npx tsx scripts/check-csharp-tracer.mts
import assert from 'node:assert/strict';
import { executeCSharp } from '../algoviz-extension/src/csharp/csharpExecutor';
import { instrumentCSharp } from '../algoviz-extension/src/csharp/csharpInstrumenter';
import { findInputReads } from '../algoviz-extension/webview/input';
import { parseError } from '../algoviz-extension/webview/errors';
import { classifyStructures, readCodeHints } from '../frontend/components/visualizer/classifyStructures';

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
  assert.equal(findInputReads(stdinProgram, 'csharp').length, 1);
  assert.equal(findInputReads('// Console.ReadLine();\nclass P {}', 'csharp').length, 0);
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

// 5. Top-level statements
{
  const topLevel = `int sum = 0;
for (int i = 1; i <= 4; i++) {
    sum += i;
}
Console.WriteLine(sum);
`;
  const res = await executeCSharp(topLevel, { fileName: 'TopLevel.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.equal(res.timeline.at(-1)?.variables.sum, 10);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    '10',
  );
}

// 6. ASP.NET Core controller & class-library diagnostics
{
  const controller = `using Microsoft.AspNetCore.Mvc;
[ApiController]
[Route("api/[controller]")]
public class OrdersController : ControllerBase
{
    [HttpGet]
    public IActionResult Get() => Ok();
}`;
  const res = await executeCSharp(controller, { fileName: 'OrdersController.cs' });
  assert.match(res.error ?? '', /ASP\.NET Core/);

  const lib = `public class Calculator
{
    public int Add(int a, int b) => a + b;
}`;
  const libRes = await executeCSharp(lib, { fileName: 'Calculator.cs' });
  assert.match(libRes.error ?? '', /No Main method or top-level statements/);
}

// 7. C# container hints & __addr identity on linked-list nodes
{
  const csCode = `
    Stack<int> s = new Stack<int>();
    Queue<int> q2 = new Queue<int>();
    s.Push(1);
    q2.Enqueue(2);
  `;
  const hints = readCodeHints(csCode);
  const classified = classifyStructures({ s: [1], q2: [2] }, hints);
  assert.equal(classified.find((c) => c.name === 's')?.kind, 'stack');
  assert.equal(classified.find((c) => c.name === 'q2')?.kind, 'queue');

  const linked = `class Node { public int val; public Node next; public Node(int v) { val = v; } }
class Program {
    static void Main() {
        Node head = new Node(1);
        head.next = new Node(2);
        Console.WriteLine(head.val);
    }
}`;
  const res = await executeCSharp(linked, { fileName: 'List.cs' });
  assert.equal(res.error, undefined, res.error);
  const head = res.timeline.at(-1)?.variables.head;
  assert.equal(typeof head?.__addr, 'number');
  assert.equal(typeof head?.next?.__addr, 'number');
  assert.notEqual(head.__addr, head.next.__addr);
}

// 8. Raw string literals (including code-like braces/quotes inside)
{
  const rawStrings = `using System;
class Program
{
    static void Main()
    {
        string json = """
        {
            "name": "AlgoViz",
            "note": "int x = 1; switch (a) { case 1: break; }"
        }
        """;
        string tag = "ok";
        Console.WriteLine(json.Contains("AlgoViz") + ":" + tag);
    }
}
`;
  const res = await executeCSharp(rawStrings, { fileName: 'RawStrings.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    'True:ok',
  );
  assert.equal(res.timeline.at(-1)?.variables.tag, 'ok');
}

// 9. Loops without braces (for, foreach, while) trace every iteration
{
  const braceless = `using System;
class Program
{
    static void Main()
    {
        int sum = 0;
        for (int i = 1; i <= 4; i++)
            sum += i;
        int w = 0;
        while (w < 3)
            w++;
        int[] xs = { 10, 20, 30 };
        int total = 0;
        foreach (int x in xs)
            total += x;
        Console.WriteLine($"{sum},{w},{total}");
    }
}
`;
  const res = await executeCSharp(braceless, { fileName: 'Braceless.cs' });
  assert.equal(res.error, undefined, res.error);
  const forLoopSteps = res.timeline.filter((s) => s.line === 8);
  assert.equal(forLoopSteps.length, 4, `expected 4 iterations of braceless for-loop, got ${forLoopSteps.length}`);
  const whileSteps = res.timeline.filter((s) => s.line === 11);
  assert.equal(whileSteps.length, 3, `expected 3 iterations of braceless while-loop, got ${whileSteps.length}`);
  const foreachSteps = res.timeline.filter((s) => s.line === 15);
  assert.equal(foreachSteps.length, 3, `expected 3 iterations of braceless foreach-loop, got ${foreachSteps.length}`);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    '10,3,60',
  );
}

// 10. Nested braceless loops
{
  const nestedLoops = `using System;
class Program
{
    static void Main()
    {
        int count = 0;
        for (int i = 0; i < 3; i++)
            for (int j = 0; j < 2; j++)
                count++;
        Console.WriteLine(count);
    }
}
`;
  const res = await executeCSharp(nestedLoops, { fileName: 'NestedLoops.cs' });
  assert.equal(res.error, undefined, res.error);
  const innerSteps = res.timeline.filter((s) => s.line === 9);
  assert.equal(innerSteps.length, 6, `expected 6 inner iterations, got ${innerSteps.length}`);
  assert.equal(res.timeline.at(-1)?.variables.count, 6);
}

// 11. Switch statements (case, default, when guard)
{
  const switchCode = `using System;
class Program
{
    static string Classify(int n)
    {
        string label = "unknown";
        switch (n)
        {
            case 0:
                label = "zero";
                break;
            case int v when v > 0:
                label = "pos";
                break;
            default:
                label = "neg";
                break;
        }
        return label;
    }

    static void Main()
    {
        string r = Classify(7);
        Console.WriteLine(r);
    }
}
`;
  const res = await executeCSharp(switchCode, { fileName: 'SwitchTest.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.ok(res.timeline.some((s) => s.line === 13), 'expected step inside switch case arm');
  assert.equal(res.timeline.at(-1)?.variables.r, 'pos');
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    'pos',
  );
}

// 12. Generic methods with where constraints
{
  const genericCode = `using System;
class Program
{
    static T MaxOf<T>(T a, T b) where T : IComparable<T>
    {
        if (a.CompareTo(b) >= 0)
            return a;
        return b;
    }

    static void Main()
    {
        int m = MaxOf(12, 42);
        Console.WriteLine(m);
    }
}
`;
  const res = await executeCSharp(genericCode, { fileName: 'Generic.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.ok(res.timeline.some((s) => s.callStack.includes('MaxOf')), 'expected call stack to include MaxOf');
  assert.equal(res.timeline.at(-1)?.variables.m, 42);
}

// 13. Expression-bodied methods & lambdas
{
  const exprCode = `using System;
using System.Linq;
class Program
{
    static int Add(int a, int b) => a + b;
    static void Log(int v) => Console.WriteLine(v);

    static void Main()
    {
        int[] nums = { 1, 2, 3, 4 };
        var doubled = nums.Select(x => x * 2).ToArray();
        int sum = Add(doubled[0], doubled[3]);
        Log(sum);
    }
}
`;
  const res = await executeCSharp(exprCode, { fileName: 'ExprBody.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.ok(res.timeline.some((s) => s.callStack.includes('Add')), 'expected expression-bodied Add in call stack');
  assert.ok(res.timeline.some((s) => s.callStack.includes('Log')), 'expected expression-bodied Log in call stack');
  assert.equal(res.timeline.at(-1)?.variables.sum, 10);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    '10',
  );
}

// 14. Local functions are instrumented exactly once (no duplicate probes)
{
  const localFnCode = `using System;
class Program
{
    static void Main()
    {
        int Double(int x)
        {
            int y = x * 2;
            return y;
        }
        int ans = Double(6);
        Console.WriteLine(ans);
    }
}
`;
  const instrumented = instrumentCSharp(localFnCode, 2000, 'LocalFn.cs');
  const yDeclLine = instrumented.split('\n').find((l) => l.includes('int y = x * 2;')) ?? '';
  const stepMatches = yDeclLine.match(/__AlgoViz\.Step\(/g) ?? [];
  assert.equal(stepMatches.length, 1, `expected exactly 1 probe on local function statement, got ${stepMatches.length}`);

  const res = await executeCSharp(localFnCode, { fileName: 'LocalFn.cs' });
  assert.equal(res.error, undefined, res.error);
  assert.equal(res.timeline.at(-1)?.variables.ans, 12);
}

// 15. Nullable types, records, nested classes, and object references
{
  const modernTypes = `using System;
record Point(int X, int Y);
class Outer
{
    public class Inner
    {
        public int Value { get; set; }
    }
    public Inner Child { get; set; }
}
class Program
{
    static void Main()
    {
        int? maybe = null;
        maybe = 99;
        Point p = new Point(3, 4);
        Outer o = new Outer { Child = new Outer.Inner { Value = 7 } };
        Outer.Inner alias = o.Child;
        Console.WriteLine($"{maybe}:{p.X},{p.Y}:{alias.Value}");
    }
}
`;
  const res = await executeCSharp(modernTypes, { fileName: 'ModernTypes.cs' });
  assert.equal(res.error, undefined, res.error);
  const last = res.timeline.at(-1)?.variables;
  assert.equal(last?.maybe, 99);
  assert.equal(last?.o?.Child?.__addr, last?.alias?.__addr);
  assert.equal(
    res.timeline.flatMap((s) => s.consoleOutput.map((l) => l.message)).join('\n'),
    '99:3,4:7',
  );
}

// 16. Concurrent executions use isolated temp directories and produce independent traces
{
  const progA = `using System;
class Program { static void Main() { int a = 111; Console.WriteLine(a); } }`;
  const progB = `using System;
class Program { static void Main() { int b = 222; Console.WriteLine(b); } }`;
  const [resA, resB] = await Promise.all([
    executeCSharp(progA, { fileName: 'A.cs' }),
    executeCSharp(progB, { fileName: 'B.cs' }),
  ]);
  assert.equal(resA.error, undefined, resA.error);
  assert.equal(resB.error, undefined, resB.error);
  assert.equal(resA.timeline.at(-1)?.variables.a, 111);
  assert.equal(resB.timeline.at(-1)?.variables.b, 222);
}

// 17. Pre-aborted AbortSignal cancels cleanly
{
  const ac = new AbortController();
  ac.abort();
  const res = await executeCSharp(bubbleSort, { fileName: 'Cancelled.cs', signal: ac.signal });
  assert.match(res.error ?? '', /cancelled/i);
}

console.log('Passed all C# extension tracer checks.');
