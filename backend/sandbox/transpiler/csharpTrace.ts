// Appended after the user's compilation unit so C# compiler line numbers stay intact.
// All BCL references are global::System.* so no extra `using` directives are needed at line 1.
export const csharpTrace = (limit: number) => String.raw`
#nullable disable
#pragma warning disable
internal static class __AlgoViz {
  private static int _count, _size, _remaining;
  private static readonly global::System.Collections.Generic.List<string> _stack = new global::System.Collections.Generic.List<string>();

  internal readonly struct Frame : global::System.IDisposable {
    public void Dispose() {
      if (_stack.Count > 0) _stack.RemoveAt(_stack.Count - 1);
    }
  }

  internal static Frame Enter(string name) {
    _stack.Add(name);
    return default;
  }

  private static string Quote(string s) {
    if (s == null) return "null";
    var b = new global::System.Text.StringBuilder("\"");
    int max = s.Length < 512 ? s.Length : 512;
    for (int i = 0; i < max; i++) {
      char c = s[i];
      if (c == '"' || c == '\\') b.Append('\\').Append(c);
      else if (c < 32) b.Append("\\u").Append(((int)c).ToString("x4"));
      else b.Append(c);
    }
    if (s.Length > 512) b.Append('…');
    b.Append('"');
    return b.ToString();
  }

  private static string Json(object v, int depth, global::System.Collections.Generic.HashSet<object> path) {
    if (v == null) return "null";
    if (--_remaining < 0 || depth > 8) return Quote("…");
    var t = v.GetType();
    if (v is string s) return Quote(s);
    if (v is char ch) return Quote(ch.ToString());
    if (v is bool bo) return bo ? "true" : "false";
    if (v is global::System.Enum e) return Quote(e.ToString());
    if (v is byte || v is sbyte || v is short || v is ushort || v is int || v is uint || v is long || v is ulong || v is decimal) {
      return global::System.Convert.ToString(v, global::System.Globalization.CultureInfo.InvariantCulture) ?? "0";
    }
    if (v is float f) {
      return float.IsFinite(f) ? f.ToString(global::System.Globalization.CultureInfo.InvariantCulture) : Quote(f.ToString(global::System.Globalization.CultureInfo.InvariantCulture));
    }
    if (v is double d) {
      return double.IsFinite(d) ? d.ToString(global::System.Globalization.CultureInfo.InvariantCulture) : Quote(d.ToString(global::System.Globalization.CultureInfo.InvariantCulture));
    }
    if (v is global::System.Text.StringBuilder sb) return Quote(sb.ToString());
    if (!t.IsValueType && !path.Add(v)) return Quote("[Circular]");
    try {
      if (v is global::System.Array arr) {
        if (arr.Rank == 2) {
          int rows = arr.GetLength(0), cols = arr.GetLength(1);
          var rlist = new global::System.Collections.Generic.List<string>();
          for (int r = 0; r < rows && _remaining > 0; r++) {
            var clist = new global::System.Collections.Generic.List<string>();
            for (int c = 0; c < cols && _remaining > 0; c++) clist.Add(Json(arr.GetValue(r, c), depth + 1, path));
            rlist.Add("[" + string.Join(",", clist) + "]");
          }
          return "[" + string.Join(",", rlist) + "]";
        }
        var items = new global::System.Collections.Generic.List<string>();
        foreach (var item in arr) {
          if (_remaining <= 0) break;
          items.Add(Json(item, depth + 1, path));
        }
        return "[" + string.Join(",", items) + "]";
      }
      if (v is global::System.Collections.IDictionary dict) {
        var entries = new global::System.Collections.Generic.List<string>();
        foreach (global::System.Collections.DictionaryEntry entry in dict) {
          if (_remaining <= 0) break;
          var key = entry.Key;
          string label = key == null ? "null" : (key.GetType().IsPrimitive || key is string || key is char || key is decimal || key is global::System.Enum ? global::System.Convert.ToString(key, global::System.Globalization.CultureInfo.InvariantCulture) ?? "null" : key.GetType().Name);
          entries.Add(Quote(label) + ":" + Json(entry.Value, depth + 1, path));
        }
        return "{" + string.Join(",", entries) + "}";
      }
      if (v is global::System.Collections.IEnumerable seq && (t.Namespace == null || t.Namespace.StartsWith("System.Collections"))) {
        var items = new global::System.Collections.Generic.List<string>();
        foreach (var item in seq) {
          if (_remaining <= 0) break;
          items.Add(Json(item, depth + 1, path));
        }
        bool isStack = v is global::System.Collections.Stack || (t.IsGenericType && t.GetGenericTypeDefinition().FullName == "System.Collections.Generic.Stack\u00601");
        if (isStack) items.Reverse();
        return "[" + string.Join(",", items) + "]";
      }
      if (t.IsGenericType && t.GetGenericTypeDefinition().FullName == "System.Collections.Generic.PriorityQueue\u00602") {
        var unorderedProp = t.GetProperty("UnorderedItems");
        if (unorderedProp?.GetValue(v) is global::System.Collections.IEnumerable pqItems) {
          var items = new global::System.Collections.Generic.List<string>();
          foreach (var entry in pqItems) {
            if (_remaining <= 0) break;
            if (entry != null) {
              var et = entry.GetType();
              var f1 = et.GetField("Item1");
              var f2 = et.GetField("Item2");
              if (f1 != null && f2 != null) {
                items.Add("[" + Json(f1.GetValue(entry), depth + 1, path) + "," + Json(f2.GetValue(entry), depth + 1, path) + "]");
                continue;
              }
            }
            items.Add(Json(entry, depth + 1, path));
          }
          return "[" + string.Join(",", items) + "]";
        }
      }
      if (t.Assembly == typeof(__AlgoViz).Assembly) {
        var fields = new global::System.Collections.Generic.List<string>();
        if (!t.IsValueType) {
          fields.Add("\"__addr\":" + global::System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(v));
        }
        var flags = global::System.Reflection.BindingFlags.Instance | global::System.Reflection.BindingFlags.Public | global::System.Reflection.BindingFlags.NonPublic | global::System.Reflection.BindingFlags.DeclaredOnly;
        for (var cur = t; cur != null && cur.Assembly == typeof(__AlgoViz).Assembly; cur = cur.BaseType) {
          foreach (var fld in cur.GetFields(flags)) {
            if (_remaining <= 0) break;
            if (fld.Name.Contains('<') || fld.Name.Contains('>')) continue;
            fields.Add(Quote(fld.Name) + ":" + Json(fld.GetValue(v), depth + 1, path));
          }
          foreach (var prop in cur.GetProperties(flags)) {
            if (_remaining <= 0) break;
            if (!prop.CanRead || prop.GetIndexParameters().Length > 0) continue;
            var getter = prop.GetGetMethod(true);
            if (getter == null || getter.IsStatic) continue;
            fields.Add(Quote(prop.Name) + ":" + Json(prop.GetValue(v), depth + 1, path));
          }
        }
        return "{" + string.Join(",", fields) + "}";
      }
      return Quote(t.Name);
    } catch {
      return Quote(t.Name);
    } finally {
      if (!t.IsValueType) path.Remove(v);
    }
  }

  internal static void Step(int line, string method, int entry, params object[] pairs) {
    if (++_count > ${limit} || _size > 450000) {
      global::System.Console.Error.WriteLine("AlgoViz trace limit reached. Try a smaller input.");
      global::System.Environment.Exit(1);
    }
    var stackJson = new global::System.Collections.Generic.List<string>();
    if (_stack.Count > 0) {
      for (int i = 0; i < _stack.Count; i++) stackJson.Add(Quote(_stack[i]));
    } else {
      stackJson.Add(Quote(method));
    }
    var varsJson = new global::System.Collections.Generic.List<string>();
    for (int i = 0; i + 1 < pairs.Length; i += 2) {
      _remaining = 256;
      var path = new global::System.Collections.Generic.HashSet<object>(global::System.Collections.Generic.ReferenceEqualityComparer.Instance);
      varsJson.Add(Quote((string)pairs[i]) + ":" + Json(pairs[i + 1], 0, path));
    }
    string record = "__AVC__[" + line + ",[" + string.Join(",", stackJson) + "],{" + string.Join(",", varsJson) + "}," + entry + "]";
    _size += record.Length;
    global::System.Console.WriteLine(record);
  }
}
#pragma warning restore
#nullable restore
`;
