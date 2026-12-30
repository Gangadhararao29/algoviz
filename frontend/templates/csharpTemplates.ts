import type { CodeTemplate } from '../codeTemplates';

function example(
  name: string,
  category: string,
  description: string,
  body: string,
  members = '',
): CodeTemplate {
  return {
    name,
    category,
    description,
    language: 'csharp',
    code: `using System;
using System.Collections.Generic;

public class Program {
${members}    public static void Main(string[] args) {
${body
  .split('\n')
  .map((line) => '        ' + line)
  .join('\n')}
    }
}`,
  };
}

export const CSHARP_TEMPLATES: CodeTemplate[] = [
  example(
    'Bubble Sort',
    'Sorting',
    'Compare adjacent values and swap them into order.',
    `int[] nums = { 64, 25, 12, 22, 11 };
for (int i = 0; i < nums.Length - 1; i++) {
    for (int j = 0; j < nums.Length - 1 - i; j++) {
        if (nums[j] > nums[j + 1]) {
            int temp = nums[j];
            nums[j] = nums[j + 1];
            nums[j + 1] = temp;
        }
    }
}
Console.WriteLine("Sorted: " + string.Join(", ", nums));`,
  ),
  example(
    'Insertion Sort',
    'Sorting',
    'Shift larger elements right to insert each key in place.',
    `int[] nums = { 9, 4, 7, 1, 5, 2 };
for (int i = 1; i < nums.Length; i++) {
    int key = nums[i];
    int j = i - 1;
    while (j >= 0 && nums[j] > key) {
        nums[j + 1] = nums[j];
        j--;
    }
    nums[j + 1] = key;
}
Console.WriteLine(string.Join(", ", nums));`,
  ),
  example(
    'Selection Sort',
    'Sorting',
    'Select the smallest remaining element each pass.',
    `int[] nums = { 29, 10, 14, 37, 13 };
for (int i = 0; i < nums.Length - 1; i++) {
    int minIdx = i;
    for (int j = i + 1; j < nums.Length; j++) {
        if (nums[j] < nums[minIdx]) minIdx = j;
    }
    int temp = nums[i];
    nums[i] = nums[minIdx];
    nums[minIdx] = temp;
}
Console.WriteLine(string.Join(", ", nums));`,
  ),
  example(
    'Merge Sort',
    'Sorting',
    'Divide the array recursively and merge sorted halves.',
    `int[] nums = { 38, 27, 43, 3, 9, 82, 10 };
MergeSort(nums, 0, nums.Length - 1);
Console.WriteLine(string.Join(", ", nums));`,
    `    static void MergeSort(int[] arr, int left, int right) {
        if (left >= right) return;
        int mid = (left + right) / 2;
        MergeSort(arr, left, mid);
        MergeSort(arr, mid + 1, right);
        Merge(arr, left, mid, right);
    }

    static void Merge(int[] arr, int left, int mid, int right) {
        int[] temp = new int[right - left + 1];
        int i = left, j = mid + 1, k = 0;
        while (i <= mid && j <= right) {
            if (arr[i] <= arr[j]) temp[k++] = arr[i++];
            else temp[k++] = arr[j++];
        }
        while (i <= mid) temp[k++] = arr[i++];
        while (j <= right) temp[k++] = arr[j++];
        for (int p = 0; p < temp.Length; p++) arr[left + p] = temp[p];
    }

`,
  ),
  example(
    'Binary Search',
    'Searching',
    'Halve the search range until the target is found.',
    `int[] nums = { 1, 4, 7, 9, 12, 16, 21 };
int left = 0, right = nums.Length - 1, target = 12;
while (left <= right) {
    int mid = (left + right) / 2;
    if (nums[mid] == target) {
        Console.WriteLine("Found at index " + mid);
        break;
    }
    if (nums[mid] < target) left = mid + 1;
    else right = mid - 1;
}`,
  ),
  example(
    'Two Sum',
    'Hash Maps',
    'Find two indices summing to a target using a Dictionary.',
    `int[] nums = { 2, 7, 11, 15 };
int target = 9;
var seen = new Dictionary<int, int>();
for (int i = 0; i < nums.Length; i++) {
    int need = target - nums[i];
    if (seen.ContainsKey(need)) {
        Console.WriteLine(seen[need] + ", " + i);
        break;
    }
    seen[nums[i]] = i;
}`,
  ),
  example(
    'Word Frequencies',
    'Hash Maps',
    'Count occurrences using Dictionary<string, int>.',
    `string[] words = { "red", "blue", "red", "green", "blue", "red" };
var counts = new Dictionary<string, int>();
foreach (string word in words) {
    if (counts.ContainsKey(word)) counts[word]++;
    else counts[word] = 1;
}
foreach (var pair in counts) {
    Console.WriteLine(pair.Key + ": " + pair.Value);
}`,
  ),
  example(
    'Fibonacci',
    'Recursion',
    'Watch recursive calls branch and return.',
    `int result = Fib(6);
Console.WriteLine("fib(6) = " + result);`,
    `    static int Fib(int n) {
        if (n < 2) return n;
        return Fib(n - 1) + Fib(n - 2);
    }

`,
  ),
  example(
    'Reverse Linked List',
    'Linked Lists',
    'Reverse node links iteratively using three pointers.',
    `Node head = new Node(1, new Node(2, new Node(3, new Node(4, null))));
Node prev = null;
Node curr = head;
while (curr != null) {
    Node next = curr.next;
    curr.next = prev;
    prev = curr;
    curr = next;
}
head = prev;
Console.WriteLine("New head: " + head.value);`,
    `    class Node {
        public int value;
        public Node next;
        public Node(int value, Node next) {
            this.value = value;
            this.next = next;
        }
    }

`,
  ),
  example(
    'Binary Search Tree',
    'Trees',
    'Insert values into a BST and traverse in order.',
    `TreeNode root = null;
int[] values = { 8, 3, 10, 1, 6, 14 };
foreach (int v in values) {
    root = Insert(root, v);
}
InOrder(root);`,
    `    class TreeNode {
        public int val;
        public TreeNode left;
        public TreeNode right;
        public TreeNode(int val) { this.val = val; }
    }

    static TreeNode Insert(TreeNode node, int val) {
        if (node == null) return new TreeNode(val);
        if (val < node.val) node.left = Insert(node.left, val);
        else node.right = Insert(node.right, val);
        return node;
    }

    static void InOrder(TreeNode node) {
        if (node == null) return;
        InOrder(node.left);
        Console.WriteLine(node.val);
        InOrder(node.right);
    }

`,
  ),
  example(
    'Valid Parentheses',
    'Stacks & Queues',
    'Match brackets with a Stack<char>.',
    `string expr = "{[()]}";
var stack = new Stack<char>();
bool valid = true;
foreach (char c in expr) {
    if (c == '(' || c == '[' || c == '{') {
        stack.Push(c);
    } else {
        if (stack.Count == 0) { valid = false; break; }
        char open = stack.Pop();
        if ((c == ')' && open != '(') || (c == ']' && open != '[') || (c == '}' && open != '{')) {
            valid = false;
            break;
        }
    }
}
Console.WriteLine(valid && stack.Count == 0);`,
  ),
  example(
    'BFS Graph Traversal',
    'Graphs',
    'Visit graph nodes level by level using a Queue<int>.',
    `int[][] graph = {
    new[] { 1, 2 },
    new[] { 0, 3, 4 },
    new[] { 0, 4 },
    new[] { 1, 5 },
    new[] { 1, 2, 5 },
    new[] { 3, 4 }
};
bool[] visited = new bool[graph.Length];
var queue = new Queue<int>();
queue.Enqueue(0);
visited[0] = true;
while (queue.Count > 0) {
    int node = queue.Dequeue();
    Console.WriteLine("Visit " + node);
    foreach (int next in graph[node]) {
        if (!visited[next]) {
            visited[next] = true;
            queue.Enqueue(next);
        }
    }
}`,
  ),
  example(
    'Matrix Transpose',
    'Matrices',
    'Swap rows and columns in a 2D array.',
    `int[,] grid = { { 1, 2, 3 }, { 4, 5, 6 } };
int rows = grid.GetLength(0);
int cols = grid.GetLength(1);
int[,] transposed = new int[cols, rows];
for (int i = 0; i < rows; i++) {
    for (int j = 0; j < cols; j++) {
        transposed[j, i] = grid[i, j];
    }
}
Console.WriteLine("Transposed " + cols + "x" + rows);`,
  ),
  example(
    'LCS DP Table',
    'Dynamic Programming',
    'Fill a 2D dynamic programming table for longest common subsequence.',
    `string a = "ABCBD";
string b = "BDCAB";
int m = a.Length, n = b.Length;
int[,] dp = new int[m + 1, n + 1];
for (int i = 1; i <= m; i++) {
    for (int j = 1; j <= n; j++) {
        if (a[i - 1] == b[j - 1]) dp[i, j] = dp[i - 1, j - 1] + 1;
        else dp[i, j] = Math.Max(dp[i - 1, j], dp[i, j - 1]);
    }
}
Console.WriteLine("LCS length: " + dp[m, n]);`,
  ),
  example(
    'Coin Change',
    'Dynamic Programming',
    'Compute the minimum coins needed for an amount.',
    `int[] coins = { 1, 3, 4 };
int amount = 6;
int[] dp = new int[amount + 1];
for (int i = 1; i <= amount; i++) dp[i] = amount + 1;
for (int i = 1; i <= amount; i++) {
    foreach (int coin in coins) {
        if (coin <= i && dp[i - coin] + 1 < dp[i]) {
            dp[i] = dp[i - coin] + 1;
        }
    }
}
Console.WriteLine("Min coins: " + dp[amount]);`,
  ),
  example(
    'Read Standard Input',
    'Basics',
    'Read values from standard input and compute their sum.',
    `string line = Console.ReadLine() ?? "10 20 30";
string[] parts = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
int sum = 0;
foreach (string part in parts) {
    sum += int.Parse(part);
}
Console.WriteLine("Sum = " + sum);`,
  ),
];
