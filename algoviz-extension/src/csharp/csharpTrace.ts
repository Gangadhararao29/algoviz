// Appended after the user's C# compilation unit so line numbers in Program.cs stay intact.
export const csharpTrace = (limit: number, fileName = 'Program.cs') => `
internal static class __AlgoViz
{
    private static readonly object _lock = new object();
    private static int _count;
    private static int _size;
    private static int _remaining;

    private sealed class _RefComparer : global::System.Collections.Generic.IEqualityComparer<object>
    {
        public static readonly _RefComparer Instance = new _RefComparer();
        public new bool Equals(object x, object y) => ReferenceEquals(x, y);
        public int GetHashCode(object obj) => global::System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(obj);
    }

    private static string Quote(string s)
    {
        if (s == null) return "null";
        var b = new global::System.Text.StringBuilder("\\"");
        int max = s.Length < 512 ? s.Length : 512;
        for (int i = 0; i < max; i++)
        {
            char c = s[i];
            if (c == '"' || c == '\\\\') { b.Append('\\\\').Append(c); }
            else if (c < 32) { b.Append("\\\\u").Append(((int)c).ToString("x4")); }
            else { b.Append(c); }
        }
        if (s.Length > 512) b.Append("…");
        return b.Append('"').ToString();
    }

    private static string ToJson(
        object v,
        int depth,
        global::System.Collections.Generic.HashSet<object> path)
    {
        if (v == null) return "null";
        if (--_remaining < 0 || depth > 8) return Quote("…");

        if (v is string s) return Quote(s);
        if (v is char ch) return Quote(ch.ToString());
        if (v is bool bo) return bo ? "true" : "false";
        if (v is global::System.Enum en) return Quote(en.ToString());

        if (v is sbyte || v is byte || v is short || v is ushort ||
            v is int || v is uint || v is long || v is ulong || v is decimal)
        {
            return global::System.Convert.ToString(v, global::System.Globalization.CultureInfo.InvariantCulture);
        }
        if (v is float f)
        {
            return float.IsFinite(f)
                ? f.ToString(global::System.Globalization.CultureInfo.InvariantCulture)
                : Quote(f.ToString(global::System.Globalization.CultureInfo.InvariantCulture));
        }
        if (v is double d)
        {
            return double.IsFinite(d)
                ? d.ToString(global::System.Globalization.CultureInfo.InvariantCulture)
                : Quote(d.ToString(global::System.Globalization.CultureInfo.InvariantCulture));
        }

        if (v is global::System.Text.StringBuilder sb) return Quote(sb.ToString());

        var t = v.GetType();
        if (!t.IsValueType)
        {
            if (!path.Add(v)) return Quote("[Circular]");
        }

        try
        {
            if (v is global::System.Collections.IDictionary dict)
            {
                var parts = new global::System.Collections.Generic.List<string>();
                foreach (global::System.Collections.DictionaryEntry entry in dict)
                {
                    if (_remaining <= 0) break;
                    string key = entry.Key == null ? "null" : entry.Key.ToString();
                    parts.Add(Quote(key) + ":" + ToJson(entry.Value, depth + 1, path));
                }
                return "{" + string.Join(",", parts) + "}";
            }

            if (v is global::System.Collections.IEnumerable seq)
            {
                var items = new global::System.Collections.Generic.List<string>();
                foreach (var item in seq)
                {
                    if (_remaining <= 0) break;
                    items.Add(ToJson(item, depth + 1, path));
                }
                return "[" + string.Join(",", items) + "]";
            }

            var fields = new global::System.Collections.Generic.List<string>();
            if (!t.IsValueType)
            {
                fields.Add("\\"__addr\\":" + global::System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(v));
            }
            var flags = global::System.Reflection.BindingFlags.Instance |
                        global::System.Reflection.BindingFlags.Public |
                        global::System.Reflection.BindingFlags.NonPublic |
                        global::System.Reflection.BindingFlags.DeclaredOnly;
            for (var c = t; c != null && c != typeof(object) && c.Assembly == typeof(__AlgoViz).Assembly; c = c.BaseType)
            {
                foreach (var field in c.GetFields(flags))
                {
                    if (_remaining <= 0) break;
                    if (field.Name.StartsWith("<")) continue;
                    try
                    {
                        fields.Add(Quote(field.Name) + ":" + ToJson(field.GetValue(v), depth + 1, path));
                    }
                    catch { }
                }
                foreach (var prop in c.GetProperties(flags))
                {
                    if (_remaining <= 0) break;
                    if (!prop.CanRead || prop.GetIndexParameters().Length > 0) continue;
                    try
                    {
                        fields.Add(Quote(prop.Name) + ":" + ToJson(prop.GetValue(v), depth + 1, path));
                    }
                    catch { }
                }
            }
            return fields.Count > 0 ? "{" + string.Join(",", fields) + "}" : Quote(t.Name);
        }
        catch
        {
            return Quote(t.Name);
        }
        finally
        {
            if (!t.IsValueType) path.Remove(v);
        }
    }

    internal static void Step(int line, int entry, params object[] pairs)
    {
        lock (_lock)
        {
            if (++_count > ${limit} || _size > 450000)
            {
                global::System.Console.Error.WriteLine("AlgoViz trace limit reached. Try a smaller input.");
                global::System.Environment.Exit(1);
            }

            var trace = new global::System.Diagnostics.StackTrace(false);
            var frames = trace.GetFrames();
            var stack = new global::System.Collections.Generic.List<string>();
            if (frames != null)
            {
                for (int i = frames.Length - 1; i >= 1; i--)
                {
                    var method = frames[i].GetMethod();
                    if (method == null) continue;
                    if (method.DeclaringType != null && method.DeclaringType.Assembly == typeof(__AlgoViz).Assembly)
                    {
                        string name = method.Name;
                        if (name.StartsWith("<") && name.Contains("$")) name = "Main";
                        stack.Add(Quote(name));
                    }
                }
            }
            if (stack.Count == 0) stack.Add(Quote("Main"));

            var vars = new global::System.Collections.Generic.List<string>();
            for (int i = 0; i + 1 < pairs.Length; i += 2)
            {
                _remaining = 256;
                var name = pairs[i] as string ?? "v";
                vars.Add(Quote(name) + ":" + ToJson(pairs[i + 1], 0, new global::System.Collections.Generic.HashSet<object>(_RefComparer.Instance)));
            }

            string record = "__AVCS__[" + line + ",[" + string.Join(",", stack) + "],{" + string.Join(",", vars) + "}," + entry + "]";
            _size += record.Length;
            global::System.Console.WriteLine(record);
        }
    }
}
// Source file: ${fileName}
`;
