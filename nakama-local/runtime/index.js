"use strict";

function _slicedToArray(e, i) { return _iterableToArrayLimit(e, i) || _unsupportedIterableToArray(e, i) || _nonIterableRest(); }
function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _iterableToArrayLimit(r, l) { var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == t || t === ("undefined" != typeof Symbol && [][Symbol.iterator]) || t === []["@@iterator"])) return r; if (null != t) { var e, n, i, a, o = [], u = !0, f = !1; try { if (i = (t = t.call(r)).next, 0 === l) { if (Object(t) !== t) return; u = !1; } else for (; !(u = (e = i.call(t)).done) && (o.push(e.value), o.length !== l); u = !0); } catch (r) { f = !0, n = r; } finally { try { if (!u && null != (a = t.return) && (a = a.call(t), Object(a) !== a)) return; } finally { if (f) throw n; } } return o; } }
function _readOnlyError(r) { throw new TypeError('"' + r + '" is read-only'); }
function _defineProperty(r, t, o) { return (t = _toPropertyKey(t)) in r ? Object.defineProperty(r, t, { value: o, enumerable: !0, configurable: !0, writable: !0 }) : r[t] = o, r; }
function _classCallCheck(a, o) { if (!{}.isPrototypeOf.call(o.prototype, a)) throw new TypeError("Cannot call a class as a function"); }
function _defineProperties(r, t) { for (var o = 0; o < t.length; o++) { var i = t[o]; i.enumerable = i.enumerable || !1, i.configurable = !0, "value" in i && (i.writable = !0), Object.defineProperty(r, _toPropertyKey(i.key), i); } }
function _createClass(e, r, t) { return r && _defineProperties(e.prototype, r), t && _defineProperties(e, t), Object.defineProperty(e, "prototype", { writable: !1 }), e; }
function _toPropertyKey(r) { var o = _toPrimitive(r, "string"); return "symbol" == _typeof(o) ? o : o + ""; }
function _toPrimitive(t, e) { if ("object" != _typeof(t) && "function" != typeof t || !t) return t; for (var i, o, r = _toPrimitive.call, n = "undefined" != typeof Symbol && null != (i = t[Symbol.toPrimitive]), f = n ? 1 : 2; f--;) if ((n || "function" == typeof (i = "string" === e == !f ? t.valueOf : t.toString)) && ("object" != _typeof(o = n ? r.call(i, t, e || "default") : r.call(i, t)) && "function" != typeof o || !o)) return o; throw new TypeError(n ? "@@toPrimitive must return a primitive value." : "Cannot convert object to primitive value"); }
function _callSpread(a, e, l) { return a.apply(e, l); }
function _toConsumableArray(t) { var m = _iterableToArray(t); return m === t ? _arrayLikeToArray(t) : m || _unsupportedIterableToArray(t) || _nonIterableSpread(); }
function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }
function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }
function _createForOfIteratorHelper(e, t) { var _n = "undefined" != typeof Symbol && e[Symbol.iterator] || e["@@iterator"]; if (!_n) { if (Array.isArray(e) || (_n = _unsupportedIterableToArray(e)) || t && e && "number" == typeof e.length) { _n && (e = _n); var o = 0, F = function F() {}; return { s: F, n: function n() { return o >= e.length ? { done: !0 } : { done: !1, value: e[o++] }; }, e: function e(r) { throw r; }, f: F }; } throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); } var a, i, u = !0; return { s: function s() { _n = _n.call(e); }, n: function n() { u = !0; var r = _n.next(); return r.done ? { done: !0 } : { value: r.value, done: u = !1 }; }, e: function e(r) { a = !0, i = r; }, f: function f() { try { if (!u) { var r = _n.return; if (null != r && (r = r.call(_n), Object(r) !== r)) throw TypeError("iterator result is not an object"); } } finally { if (a) throw i; } } }; }
function _unsupportedIterableToArray(t, e) { if (t) { if ("string" == typeof t) return _arrayLikeToArray(t, e); var o = {}.toString.call(t).slice(8, -1); return "Object" === o && t.constructor && (o = t.constructor.name), "Map" === o || "Set" === o ? Array.from(t) : "Arguments" === o || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(o) ? _arrayLikeToArray(t, e) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
var ChessEngine = function () {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = function __defNormalProp(obj, key, value) {
    return key in obj ? __defProp(obj, key, {
      enumerable: true,
      configurable: true,
      writable: true,
      value: value
    }) : obj[key] = value;
  };
  var __spreadValues = function __spreadValues(a, b) {
    for (var prop in b || (b = {})) if (__hasOwnProp.call(b, prop)) __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols) {
      var _iterator = _createForOfIteratorHelper(__getOwnPropSymbols(b)),
        _step;
      try {
        for (_iterator.s(); !(_step = _iterator.n()).done;) {
          var prop = _step.value;
          if (__propIsEnum.call(b, prop)) __defNormalProp(a, prop, b[prop]);
        }
      } catch (err) {
        _iterator.e(err);
      } finally {
        _iterator.f();
      }
    }
    return a;
  };
  var __commonJS = function __commonJS(cb, mod) {
    return function __require() {
      try {
        return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = {
          exports: {}
        }).exports, mod), mod.exports;
      } catch (e) {
        throw mod = 0, e;
      }
    };
  };
  var __publicField = function __publicField(obj, key, value) {
    return __defNormalProp(obj, _typeof(key) !== "symbol" ? key + "" : key, value);
  };

  // ../node_modules/chess.js/dist/cjs/chess.js
  var require_chess = __commonJS({
    "../node_modules/chess.js/dist/cjs/chess.js": function _node_modules_chessJs_dist_cjs_chessJs(exports) {
      function rootNode(comment) {
        return comment !== null ? {
          comment: comment,
          variations: []
        } : {
          variations: []
        };
      }
      function node(move, suffix, nag, comment, variations) {
        var node2 = {
          move: move,
          variations: variations
        };
        if (suffix) {
          node2.suffix = suffix;
        }
        if (nag) {
          node2.nag = nag;
        }
        if (comment !== null) {
          node2.comment = comment;
        }
        return node2;
      }
      function lineToTree() {
        for (var _len = arguments.length, nodes = new Array(_len), _key = 0; _key < _len; _key++) {
          nodes[_key] = arguments[_key];
        }
        var root = nodes[0],
          rest = _arrayLikeToArray(nodes).slice(1);
        var parent = root;
        var _iterator2 = _createForOfIteratorHelper(rest),
          _step2;
        try {
          for (_iterator2.s(); !(_step2 = _iterator2.n()).done;) {
            var child = _step2.value;
            if (child !== null) {
              parent.variations = [child].concat(_toConsumableArray(child.variations));
              child.variations = [];
              parent = child;
            }
          }
        } catch (err) {
          _iterator2.e(err);
        } finally {
          _iterator2.f();
        }
        return root;
      }
      function pgn(headers, game) {
        var _a;
        if (game.marker && game.marker.comment) {
          var node2 = game.root;
          while (true) {
            var next = node2.variations[0];
            if (!next) {
              node2.comment = game.marker.comment;
              break;
            }
            node2 = next;
          }
        }
        return {
          headers: headers,
          root: game.root,
          result: (_a = game.marker && game.marker.result) != null ? _a : void 0
        };
      }
      function peg$subclass(child, parent) {
        function C() {
          this.constructor = child;
        }
        C.prototype = parent.prototype;
        child.prototype = new C();
      }
      function peg$SyntaxError(message, expected, found, location) {
        var self = Error.call(this, message);
        if (Object.setPrototypeOf) {
          Object.setPrototypeOf(self, peg$SyntaxError.prototype);
        }
        self.expected = expected;
        self.found = found;
        self.location = location;
        self.name = "SyntaxError";
        return self;
      }
      peg$subclass(peg$SyntaxError, Error);
      function peg$padEnd(str, targetLength, padString) {
        padString = padString || " ";
        if (str.length > targetLength) {
          return str;
        }
        targetLength -= str.length;
        padString += padString.repeat(targetLength);
        return str + padString.slice(0, targetLength);
      }
      peg$SyntaxError.prototype.format = function (sources) {
        var str = "Error: " + this.message;
        if (this.location) {
          var src = null;
          var k;
          for (k = 0; k < sources.length; k++) {
            if (sources[k].source === this.location.source) {
              src = sources[k].text.split(/\r\n|\n|\r/g);
              break;
            }
          }
          var s = this.location.start;
          var offset_s = this.location.source && typeof this.location.source.offset === "function" ? this.location.source.offset(s) : s;
          var loc = this.location.source + ":" + offset_s.line + ":" + offset_s.column;
          if (src) {
            var e = this.location.end;
            var filler = peg$padEnd("", offset_s.line.toString().length, " ");
            var line = src[s.line - 1];
            var last = s.line === e.line ? e.column : line.length + 1;
            var hatLen = last - s.column || 1;
            str += "\n --> " + loc + "\n" + filler + " |\n" + offset_s.line + " | " + line + "\n" + filler + " | " + peg$padEnd("", s.column - 1, " ") + peg$padEnd("", hatLen, "^");
          } else {
            str += "\n at " + loc;
          }
        }
        return str;
      };
      peg$SyntaxError.buildMessage = function (expected, found) {
        var DESCRIBE_EXPECTATION_FNS = {
          literal: function literal(expectation) {
            return '"' + literalEscape(expectation.text) + '"';
          },
          class: function _class(expectation) {
            var escapedParts = expectation.parts.map(function (part) {
              return Array.isArray(part) ? classEscape(part[0]) + "-" + classEscape(part[1]) : classEscape(part);
            });
            return "[" + (expectation.inverted ? "^" : "") + escapedParts.join("") + "]";
          },
          any: function any() {
            return "any character";
          },
          end: function end() {
            return "end of input";
          },
          other: function other(expectation) {
            return expectation.description;
          }
        };
        function hex(ch) {
          return ch.charCodeAt(0).toString(16).toUpperCase();
        }
        function literalEscape(s) {
          return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, function (ch) {
            return "\\x0" + hex(ch);
          }).replace(/[\x10-\x1F\x7F-\x9F]/g, function (ch) {
            return "\\x" + hex(ch);
          });
        }
        function classEscape(s) {
          return s.replace(/\\/g, "\\\\").replace(/\]/g, "\\]").replace(/\^/g, "\\^").replace(/-/g, "\\-").replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, function (ch) {
            return "\\x0" + hex(ch);
          }).replace(/[\x10-\x1F\x7F-\x9F]/g, function (ch) {
            return "\\x" + hex(ch);
          });
        }
        function describeExpectation(expectation) {
          return DESCRIBE_EXPECTATION_FNS[expectation.type](expectation);
        }
        function describeExpected(expected2) {
          var descriptions = expected2.map(describeExpectation);
          var i, j;
          descriptions.sort();
          if (descriptions.length > 0) {
            for (i = 1, j = 1; i < descriptions.length; i++) {
              if (descriptions[i - 1] !== descriptions[i]) {
                descriptions[j] = descriptions[i];
                j++;
              }
            }
            descriptions.length = j;
          }
          switch (descriptions.length) {
            case 1:
              return descriptions[0];
            case 2:
              return descriptions[0] + " or " + descriptions[1];
            default:
              return descriptions.slice(0, -1).join(", ") + ", or " + descriptions[descriptions.length - 1];
          }
        }
        function describeFound(found2) {
          return found2 ? '"' + literalEscape(found2) + '"' : "end of input";
        }
        return "Expected " + describeExpected(expected) + " but " + describeFound(found) + " found.";
      };
      function peg$parse(input, options) {
        options = options !== void 0 ? options : {};
        var peg$FAILED = {};
        var peg$source = options.grammarSource;
        var peg$startRuleFunctions = {
          pgn: peg$parsepgn
        };
        var peg$startRuleFunction = peg$parsepgn;
        var peg$c0 = "[";
        var peg$c1 = '"';
        var peg$c2 = "]";
        var peg$c3 = ".";
        var peg$c4 = "O-O-O";
        var peg$c5 = "O-O";
        var peg$c6 = "0-0-0";
        var peg$c7 = "0-0";
        var peg$c8 = "$";
        var peg$c9 = "{";
        var peg$c10 = "}";
        var peg$c11 = ";";
        var peg$c12 = "(";
        var peg$c13 = ")";
        var peg$c14 = "1-0";
        var peg$c15 = "0-1";
        var peg$c16 = "1/2-1/2";
        var peg$c17 = "*";
        var peg$r0 = /^[a-zA-Z]/;
        var peg$r1 = /^[^"]/;
        var peg$r2 = /^[0-9]/;
        var peg$r3 = /^[.]/;
        var peg$r4 = /^[a-zA-Z1-8\-=]/;
        var peg$r5 = /^[+#]/;
        var peg$r6 = /^[!?]/;
        var peg$r7 = /^[^}]/;
        var peg$r8 = /^[^\r\n]/;
        var peg$r9 = /^[ \t\r\n]/;
        var peg$e0 = peg$otherExpectation("tag pair");
        var peg$e1 = peg$literalExpectation("[", false);
        var peg$e2 = peg$literalExpectation('"', false);
        var peg$e3 = peg$literalExpectation("]", false);
        var peg$e4 = peg$otherExpectation("tag name");
        var peg$e5 = peg$classExpectation([["a", "z"], ["A", "Z"]], false, false);
        var peg$e6 = peg$otherExpectation("tag value");
        var peg$e7 = peg$classExpectation(['"'], true, false);
        var peg$e8 = peg$otherExpectation("move number");
        var peg$e9 = peg$classExpectation([["0", "9"]], false, false);
        var peg$e10 = peg$literalExpectation(".", false);
        var peg$e11 = peg$classExpectation(["."], false, false);
        var peg$e12 = peg$otherExpectation("standard algebraic notation");
        var peg$e13 = peg$literalExpectation("O-O-O", false);
        var peg$e14 = peg$literalExpectation("O-O", false);
        var peg$e15 = peg$literalExpectation("0-0-0", false);
        var peg$e16 = peg$literalExpectation("0-0", false);
        var peg$e17 = peg$classExpectation([["a", "z"], ["A", "Z"], ["1", "8"], "-", "="], false, false);
        var peg$e18 = peg$classExpectation(["+", "#"], false, false);
        var peg$e19 = peg$otherExpectation("suffix annotation");
        var peg$e20 = peg$classExpectation(["!", "?"], false, false);
        var peg$e21 = peg$otherExpectation("NAG");
        var peg$e22 = peg$literalExpectation("$", false);
        var peg$e23 = peg$otherExpectation("brace comment");
        var peg$e24 = peg$literalExpectation("{", false);
        var peg$e25 = peg$classExpectation(["}"], true, false);
        var peg$e26 = peg$literalExpectation("}", false);
        var peg$e27 = peg$otherExpectation("rest of line comment");
        var peg$e28 = peg$literalExpectation(";", false);
        var peg$e29 = peg$classExpectation(["\r", "\n"], true, false);
        var peg$e30 = peg$otherExpectation("variation");
        var peg$e31 = peg$literalExpectation("(", false);
        var peg$e32 = peg$literalExpectation(")", false);
        var peg$e33 = peg$otherExpectation("game termination marker");
        var peg$e34 = peg$literalExpectation("1-0", false);
        var peg$e35 = peg$literalExpectation("0-1", false);
        var peg$e36 = peg$literalExpectation("1/2-1/2", false);
        var peg$e37 = peg$literalExpectation("*", false);
        var peg$e38 = peg$otherExpectation("whitespace");
        var peg$e39 = peg$classExpectation([" ", "	", "\r", "\n"], false, false);
        var peg$f0 = function peg$f0(headers, game) {
          return pgn(headers, game);
        };
        var peg$f1 = function peg$f1(tagPairs) {
          return Object.fromEntries(tagPairs);
        };
        var peg$f2 = function peg$f2(tagName, tagValue) {
          return [tagName, tagValue];
        };
        var peg$f3 = function peg$f3(root, marker) {
          return {
            root: root,
            marker: marker
          };
        };
        var peg$f4 = function peg$f4(comment, moves) {
          return _callSpread(lineToTree, void 0, [rootNode(comment)].concat(_toConsumableArray(moves.flat())));
        };
        var peg$f5 = function peg$f5(san, suffix, nag, comment, variations) {
          return node(san, suffix, nag, comment, variations);
        };
        var peg$f6 = function peg$f6(nag) {
          return nag;
        };
        var peg$f7 = function peg$f7(comment) {
          return comment.replace(/[\r\n]+/g, " ");
        };
        var peg$f8 = function peg$f8(comment) {
          return comment.trim();
        };
        var peg$f9 = function peg$f9(line) {
          return line;
        };
        var peg$f10 = function peg$f10(result, comment) {
          return {
            result: result,
            comment: comment
          };
        };
        var peg$currPos = options.peg$currPos | 0;
        var peg$posDetailsCache = [{
          line: 1,
          column: 1
        }];
        var peg$maxFailPos = peg$currPos;
        var peg$maxFailExpected = options.peg$maxFailExpected || [];
        var peg$silentFails = options.peg$silentFails | 0;
        var peg$result;
        if (options.startRule) {
          if (!(options.startRule in peg$startRuleFunctions)) {
            throw new Error("Can't start parsing from rule \"" + options.startRule + '".');
          }
          peg$startRuleFunction = peg$startRuleFunctions[options.startRule];
        }
        function peg$literalExpectation(text, ignoreCase) {
          return {
            type: "literal",
            text: text,
            ignoreCase: ignoreCase
          };
        }
        function peg$classExpectation(parts, inverted, ignoreCase) {
          return {
            type: "class",
            parts: parts,
            inverted: inverted,
            ignoreCase: ignoreCase
          };
        }
        function peg$endExpectation() {
          return {
            type: "end"
          };
        }
        function peg$otherExpectation(description) {
          return {
            type: "other",
            description: description
          };
        }
        function peg$computePosDetails(pos) {
          var details = peg$posDetailsCache[pos];
          var p;
          if (details) {
            return details;
          } else {
            if (pos >= peg$posDetailsCache.length) {
              p = peg$posDetailsCache.length - 1;
            } else {
              p = pos;
              while (!peg$posDetailsCache[--p]) {}
            }
            details = peg$posDetailsCache[p];
            details = {
              line: details.line,
              column: details.column
            };
            while (p < pos) {
              if (input.charCodeAt(p) === 10) {
                details.line++;
                details.column = 1;
              } else {
                details.column++;
              }
              p++;
            }
            peg$posDetailsCache[pos] = details;
            return details;
          }
        }
        function peg$computeLocation(startPos, endPos, offset) {
          var startPosDetails = peg$computePosDetails(startPos);
          var endPosDetails = peg$computePosDetails(endPos);
          var res = {
            source: peg$source,
            start: {
              offset: startPos,
              line: startPosDetails.line,
              column: startPosDetails.column
            },
            end: {
              offset: endPos,
              line: endPosDetails.line,
              column: endPosDetails.column
            }
          };
          return res;
        }
        function peg$fail(expected) {
          if (peg$currPos < peg$maxFailPos) {
            return;
          }
          if (peg$currPos > peg$maxFailPos) {
            peg$maxFailPos = peg$currPos;
            peg$maxFailExpected = [];
          }
          peg$maxFailExpected.push(expected);
        }
        function peg$buildStructuredError(expected, found, location) {
          return new peg$SyntaxError(peg$SyntaxError.buildMessage(expected, found), expected, found, location);
        }
        function peg$parsepgn() {
          var s0, s1, s2;
          s0 = peg$currPos;
          s1 = peg$parsetagPairSection();
          s2 = peg$parsemoveTextSection();
          s0 = peg$f0(s1, s2);
          return s0;
        }
        function peg$parsetagPairSection() {
          var s0, s1, s2;
          s0 = peg$currPos;
          s1 = [];
          s2 = peg$parsetagPair();
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = peg$parsetagPair();
          }
          s2 = peg$parse_();
          s0 = peg$f1(s1);
          return s0;
        }
        function peg$parsetagPair() {
          var s0, s2, s4, s6, s7, s8, s10;
          peg$silentFails++;
          s0 = peg$currPos;
          peg$parse_();
          if (input.charCodeAt(peg$currPos) === 91) {
            s2 = peg$c0;
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e1);
            }
          }
          if (s2 !== peg$FAILED) {
            peg$parse_();
            s4 = peg$parsetagName();
            if (s4 !== peg$FAILED) {
              peg$parse_();
              if (input.charCodeAt(peg$currPos) === 34) {
                s6 = peg$c1;
                peg$currPos++;
              } else {
                s6 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e2);
                }
              }
              if (s6 !== peg$FAILED) {
                s7 = peg$parsetagValue();
                if (input.charCodeAt(peg$currPos) === 34) {
                  s8 = peg$c1;
                  peg$currPos++;
                } else {
                  s8 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e2);
                  }
                }
                if (s8 !== peg$FAILED) {
                  peg$parse_();
                  if (input.charCodeAt(peg$currPos) === 93) {
                    s10 = peg$c2;
                    peg$currPos++;
                  } else {
                    s10 = peg$FAILED;
                    if (peg$silentFails === 0) {
                      peg$fail(peg$e3);
                    }
                  }
                  if (s10 !== peg$FAILED) {
                    s0 = peg$f2(s4, s7);
                  } else {
                    peg$currPos = s0;
                    s0 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s0;
                  s0 = peg$FAILED;
                }
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            if (peg$silentFails === 0) {
              peg$fail(peg$e0);
            }
          }
          return s0;
        }
        function peg$parsetagName() {
          var s0, s1, s2;
          peg$silentFails++;
          s0 = peg$currPos;
          s1 = [];
          s2 = input.charAt(peg$currPos);
          if (peg$r0.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e5);
            }
          }
          if (s2 !== peg$FAILED) {
            while (s2 !== peg$FAILED) {
              s1.push(s2);
              s2 = input.charAt(peg$currPos);
              if (peg$r0.test(s2)) {
                peg$currPos++;
              } else {
                s2 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e5);
                }
              }
            }
          } else {
            s1 = peg$FAILED;
          }
          if (s1 !== peg$FAILED) {
            s0 = input.substring(s0, peg$currPos);
          } else {
            s0 = s1;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e4);
            }
          }
          return s0;
        }
        function peg$parsetagValue() {
          var s0, s1, s2;
          peg$silentFails++;
          s0 = peg$currPos;
          s1 = [];
          s2 = input.charAt(peg$currPos);
          if (peg$r1.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e7);
            }
          }
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = input.charAt(peg$currPos);
            if (peg$r1.test(s2)) {
              peg$currPos++;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e7);
              }
            }
          }
          s0 = input.substring(s0, peg$currPos);
          peg$silentFails--;
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e6);
          }
          return s0;
        }
        function peg$parsemoveTextSection() {
          var s0, s1, s3;
          s0 = peg$currPos;
          s1 = peg$parseline();
          peg$parse_();
          s3 = peg$parsegameTerminationMarker();
          if (s3 === peg$FAILED) {
            s3 = null;
          }
          peg$parse_();
          s0 = peg$f3(s1, s3);
          return s0;
        }
        function peg$parseline() {
          var s0, s1, s2, s3;
          s0 = peg$currPos;
          s1 = peg$parsecomment();
          if (s1 === peg$FAILED) {
            s1 = null;
          }
          s2 = [];
          s3 = peg$parsemove();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parsemove();
          }
          s0 = peg$f4(s1, s2);
          return s0;
        }
        function peg$parsemove() {
          var s0, s4, s5, s6, s7, s8, s9, s10;
          s0 = peg$currPos;
          peg$parse_();
          peg$parsemoveNumber();
          peg$parse_();
          s4 = peg$parsesan();
          if (s4 !== peg$FAILED) {
            s5 = peg$parsesuffixAnnotation();
            if (s5 === peg$FAILED) {
              s5 = null;
            }
            s6 = [];
            s7 = peg$parsenag();
            while (s7 !== peg$FAILED) {
              s6.push(s7);
              s7 = peg$parsenag();
            }
            s7 = peg$parse_();
            s8 = peg$parsecomment();
            if (s8 === peg$FAILED) {
              s8 = null;
            }
            s9 = [];
            s10 = peg$parsevariation();
            while (s10 !== peg$FAILED) {
              s9.push(s10);
              s10 = peg$parsevariation();
            }
            s0 = peg$f5(s4, s5, s6, s8, s9);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          return s0;
        }
        function peg$parsemoveNumber() {
          var s0, s1, s2, s3, s4, s5;
          peg$silentFails++;
          s0 = peg$currPos;
          s1 = [];
          s2 = input.charAt(peg$currPos);
          if (peg$r2.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e9);
            }
          }
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = input.charAt(peg$currPos);
            if (peg$r2.test(s2)) {
              peg$currPos++;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e9);
              }
            }
          }
          if (input.charCodeAt(peg$currPos) === 46) {
            s2 = peg$c3;
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e10);
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = peg$parse_();
            s4 = [];
            s5 = input.charAt(peg$currPos);
            if (peg$r3.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e11);
              }
            }
            while (s5 !== peg$FAILED) {
              s4.push(s5);
              s5 = input.charAt(peg$currPos);
              if (peg$r3.test(s5)) {
                peg$currPos++;
              } else {
                s5 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e11);
                }
              }
            }
            s1 = [s1, s2, s3, s4];
            s0 = s1;
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e8);
            }
          }
          return s0;
        }
        function peg$parsesan() {
          var s0, s1, s2, s3, s4, s5;
          peg$silentFails++;
          s0 = peg$currPos;
          s1 = peg$currPos;
          if (input.substr(peg$currPos, 5) === peg$c4) {
            s2 = peg$c4;
            peg$currPos += 5;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e13);
            }
          }
          if (s2 === peg$FAILED) {
            if (input.substr(peg$currPos, 3) === peg$c5) {
              s2 = peg$c5;
              peg$currPos += 3;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e14);
              }
            }
            if (s2 === peg$FAILED) {
              if (input.substr(peg$currPos, 5) === peg$c6) {
                s2 = peg$c6;
                peg$currPos += 5;
              } else {
                s2 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e15);
                }
              }
              if (s2 === peg$FAILED) {
                if (input.substr(peg$currPos, 3) === peg$c7) {
                  s2 = peg$c7;
                  peg$currPos += 3;
                } else {
                  s2 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e16);
                  }
                }
                if (s2 === peg$FAILED) {
                  s2 = peg$currPos;
                  s3 = input.charAt(peg$currPos);
                  if (peg$r0.test(s3)) {
                    peg$currPos++;
                  } else {
                    s3 = peg$FAILED;
                    if (peg$silentFails === 0) {
                      peg$fail(peg$e5);
                    }
                  }
                  if (s3 !== peg$FAILED) {
                    s4 = [];
                    s5 = input.charAt(peg$currPos);
                    if (peg$r4.test(s5)) {
                      peg$currPos++;
                    } else {
                      s5 = peg$FAILED;
                      if (peg$silentFails === 0) {
                        peg$fail(peg$e17);
                      }
                    }
                    if (s5 !== peg$FAILED) {
                      while (s5 !== peg$FAILED) {
                        s4.push(s5);
                        s5 = input.charAt(peg$currPos);
                        if (peg$r4.test(s5)) {
                          peg$currPos++;
                        } else {
                          s5 = peg$FAILED;
                          if (peg$silentFails === 0) {
                            peg$fail(peg$e17);
                          }
                        }
                      }
                    } else {
                      s4 = peg$FAILED;
                    }
                    if (s4 !== peg$FAILED) {
                      s3 = [s3, s4];
                      s2 = s3;
                    } else {
                      peg$currPos = s2;
                      s2 = peg$FAILED;
                    }
                  } else {
                    peg$currPos = s2;
                    s2 = peg$FAILED;
                  }
                }
              }
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = input.charAt(peg$currPos);
            if (peg$r5.test(s3)) {
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e18);
              }
            }
            if (s3 === peg$FAILED) {
              s3 = null;
            }
            s2 = [s2, s3];
            s1 = s2;
          } else {
            peg$currPos = s1;
            s1 = peg$FAILED;
          }
          if (s1 !== peg$FAILED) {
            s0 = input.substring(s0, peg$currPos);
          } else {
            s0 = s1;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e12);
            }
          }
          return s0;
        }
        function peg$parsesuffixAnnotation() {
          var s0, s1, s2;
          peg$silentFails++;
          s0 = peg$currPos;
          s1 = [];
          s2 = input.charAt(peg$currPos);
          if (peg$r6.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e20);
            }
          }
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            if (s1.length >= 2) {
              s2 = peg$FAILED;
            } else {
              s2 = input.charAt(peg$currPos);
              if (peg$r6.test(s2)) {
                peg$currPos++;
              } else {
                s2 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e20);
                }
              }
            }
          }
          if (s1.length < 1) {
            peg$currPos = s0;
            s0 = peg$FAILED;
          } else {
            s0 = s1;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e19);
            }
          }
          return s0;
        }
        function peg$parsenag() {
          var s0, s2, s3, s4, s5;
          peg$silentFails++;
          s0 = peg$currPos;
          peg$parse_();
          if (input.charCodeAt(peg$currPos) === 36) {
            s2 = peg$c8;
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e22);
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = peg$currPos;
            s4 = [];
            s5 = input.charAt(peg$currPos);
            if (peg$r2.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e9);
              }
            }
            if (s5 !== peg$FAILED) {
              while (s5 !== peg$FAILED) {
                s4.push(s5);
                s5 = input.charAt(peg$currPos);
                if (peg$r2.test(s5)) {
                  peg$currPos++;
                } else {
                  s5 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e9);
                  }
                }
              }
            } else {
              s4 = peg$FAILED;
            }
            if (s4 !== peg$FAILED) {
              s3 = input.substring(s3, peg$currPos);
            } else {
              s3 = s4;
            }
            if (s3 !== peg$FAILED) {
              s0 = peg$f6(s3);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            if (peg$silentFails === 0) {
              peg$fail(peg$e21);
            }
          }
          return s0;
        }
        function peg$parsecomment() {
          var s0;
          s0 = peg$parsebraceComment();
          if (s0 === peg$FAILED) {
            s0 = peg$parserestOfLineComment();
          }
          return s0;
        }
        function peg$parsebraceComment() {
          var s0, s1, s2, s3, s4;
          peg$silentFails++;
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 123) {
            s1 = peg$c9;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e24);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            s3 = [];
            s4 = input.charAt(peg$currPos);
            if (peg$r7.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e25);
              }
            }
            while (s4 !== peg$FAILED) {
              s3.push(s4);
              s4 = input.charAt(peg$currPos);
              if (peg$r7.test(s4)) {
                peg$currPos++;
              } else {
                s4 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e25);
                }
              }
            }
            s2 = input.substring(s2, peg$currPos);
            if (input.charCodeAt(peg$currPos) === 125) {
              s3 = peg$c10;
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e26);
              }
            }
            if (s3 !== peg$FAILED) {
              s0 = peg$f7(s2);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e23);
            }
          }
          return s0;
        }
        function peg$parserestOfLineComment() {
          var s0, s1, s2, s3, s4;
          peg$silentFails++;
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 59) {
            s1 = peg$c11;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e28);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            s3 = [];
            s4 = input.charAt(peg$currPos);
            if (peg$r8.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e29);
              }
            }
            while (s4 !== peg$FAILED) {
              s3.push(s4);
              s4 = input.charAt(peg$currPos);
              if (peg$r8.test(s4)) {
                peg$currPos++;
              } else {
                s4 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e29);
                }
              }
            }
            s2 = input.substring(s2, peg$currPos);
            s0 = peg$f8(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e27);
            }
          }
          return s0;
        }
        function peg$parsevariation() {
          var s0, s2, s3, s5;
          peg$silentFails++;
          s0 = peg$currPos;
          peg$parse_();
          if (input.charCodeAt(peg$currPos) === 40) {
            s2 = peg$c12;
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e31);
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = peg$parseline();
            if (s3 !== peg$FAILED) {
              peg$parse_();
              if (input.charCodeAt(peg$currPos) === 41) {
                s5 = peg$c13;
                peg$currPos++;
              } else {
                s5 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e32);
                }
              }
              if (s5 !== peg$FAILED) {
                s0 = peg$f9(s3);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            if (peg$silentFails === 0) {
              peg$fail(peg$e30);
            }
          }
          return s0;
        }
        function peg$parsegameTerminationMarker() {
          var s0, s1, s3;
          peg$silentFails++;
          s0 = peg$currPos;
          if (input.substr(peg$currPos, 3) === peg$c14) {
            s1 = peg$c14;
            peg$currPos += 3;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e34);
            }
          }
          if (s1 === peg$FAILED) {
            if (input.substr(peg$currPos, 3) === peg$c15) {
              s1 = peg$c15;
              peg$currPos += 3;
            } else {
              s1 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e35);
              }
            }
            if (s1 === peg$FAILED) {
              if (input.substr(peg$currPos, 7) === peg$c16) {
                s1 = peg$c16;
                peg$currPos += 7;
              } else {
                s1 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e36);
                }
              }
              if (s1 === peg$FAILED) {
                if (input.charCodeAt(peg$currPos) === 42) {
                  s1 = peg$c17;
                  peg$currPos++;
                } else {
                  s1 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e37);
                  }
                }
              }
            }
          }
          if (s1 !== peg$FAILED) {
            peg$parse_();
            s3 = peg$parsecomment();
            if (s3 === peg$FAILED) {
              s3 = null;
            }
            s0 = peg$f10(s1, s3);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          peg$silentFails--;
          if (s0 === peg$FAILED) {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e33);
            }
          }
          return s0;
        }
        function peg$parse_() {
          var s0, s1;
          peg$silentFails++;
          s0 = [];
          s1 = input.charAt(peg$currPos);
          if (peg$r9.test(s1)) {
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e39);
            }
          }
          while (s1 !== peg$FAILED) {
            s0.push(s1);
            s1 = input.charAt(peg$currPos);
            if (peg$r9.test(s1)) {
              peg$currPos++;
            } else {
              s1 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e39);
              }
            }
          }
          peg$silentFails--;
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e38);
          }
          return s0;
        }
        peg$result = peg$startRuleFunction();
        if (options.peg$library) {
          return /** @type {any} */{
            peg$result: peg$result,
            peg$currPos: peg$currPos,
            peg$FAILED: peg$FAILED,
            peg$maxFailExpected: peg$maxFailExpected,
            peg$maxFailPos: peg$maxFailPos
          };
        }
        if (peg$result !== peg$FAILED && peg$currPos === input.length) {
          return peg$result;
        } else {
          if (peg$result !== peg$FAILED && peg$currPos < input.length) {
            peg$fail(peg$endExpectation());
          }
          throw peg$buildStructuredError(peg$maxFailExpected, peg$maxFailPos < input.length ? input.charAt(peg$maxFailPos) : null, peg$maxFailPos < input.length ? peg$computeLocation(peg$maxFailPos, peg$maxFailPos + 1) : peg$computeLocation(peg$maxFailPos, peg$maxFailPos));
        }
      }
      var MASK64 = /* @__PURE__ */BigInt("0xffffffffffffffff");
      function rotl(x, k) {
        return (x << k | x >> /* @__PURE__ */BigInt("64") - k) & /* @__PURE__ */BigInt("0xffffffffffffffff");
      }
      function wrappingMul(x, y) {
        return x * y & MASK64;
      }
      function xoroshiro128(state) {
        return function () {
          var s0 = BigInt(state & MASK64);
          var s1 = BigInt(state >> /* @__PURE__ */BigInt("64") & MASK64);
          var result = wrappingMul(rotl(wrappingMul(s0, /* @__PURE__ */BigInt("5")), /* @__PURE__ */BigInt("7")), /* @__PURE__ */BigInt("9"));
          s1 ^= s0;
          s0 = (rotl(s0, /* @__PURE__ */BigInt("24")) ^ s1 ^ s1 << /* @__PURE__ */BigInt("16")) & MASK64;
          s1 = rotl(s1, /* @__PURE__ */BigInt("37"));
          state = s1 << /* @__PURE__ */BigInt("64") | s0;
          return result;
        };
      }
      var rand = xoroshiro128(/* @__PURE__ */BigInt("0xa187eb39cdcaed8f31c4b365b102e01e"));
      var PIECE_KEYS = Array.from({
        length: 2
      }, function () {
        return Array.from({
          length: 6
        }, function () {
          return Array.from({
            length: 128
          }, function () {
            return rand();
          });
        });
      });
      var EP_KEYS = Array.from({
        length: 8
      }, function () {
        return rand();
      });
      var CASTLING_KEYS = Array.from({
        length: 16
      }, function () {
        return rand();
      });
      var SIDE_KEY = rand();
      var WHITE = "w";
      var BLACK = "b";
      var PAWN = "p";
      var KNIGHT = "n";
      var BISHOP = "b";
      var ROOK = "r";
      var QUEEN = "q";
      var KING = "k";
      var DEFAULT_POSITION = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
      var Move = /*#__PURE__*/function () {
        function Move(chess, internal) {
          _classCallCheck(this, Move);
          __publicField(this, "color");
          __publicField(this, "from");
          __publicField(this, "to");
          __publicField(this, "piece");
          __publicField(this, "captured");
          __publicField(this, "promotion");
          /**
           * @deprecated This field is deprecated and will be removed in version 2.0.0.
           * Please use move descriptor functions instead: `isCapture`, `isPromotion`,
           * `isEnPassant`, `isKingsideCastle`, `isQueensideCastle`, `isCastle`, and
           * `isBigPawn`
           */
          __publicField(this, "flags");
          __publicField(this, "san");
          __publicField(this, "lan");
          __publicField(this, "before");
          __publicField(this, "after");
          var color = internal.color,
            piece = internal.piece,
            from = internal.from,
            to = internal.to,
            flags = internal.flags,
            captured = internal.captured,
            promotion = internal.promotion;
          var fromAlgebraic = algebraic(from);
          var toAlgebraic = algebraic(to);
          this.color = color;
          this.piece = piece;
          this.from = fromAlgebraic;
          this.to = toAlgebraic;
          this.san = chess["_moveToSan"](internal, chess["_moves"]({
            legal: true
          }));
          this.lan = fromAlgebraic + toAlgebraic;
          this.before = chess.fen();
          chess["_makeMove"](internal);
          this.after = chess.fen();
          chess["_undoMove"]();
          this.flags = "";
          for (var flag in BITS) {
            if (BITS[flag] & flags) {
              this.flags += FLAGS[flag];
            }
          }
          if (captured) {
            this.captured = captured;
          }
          if (promotion) {
            this.promotion = promotion;
            this.lan += promotion;
          }
        }
        return _createClass(Move, [{
          key: "isCapture",
          value: function isCapture() {
            return this.flags.indexOf(FLAGS["CAPTURE"]) > -1;
          }
        }, {
          key: "isPromotion",
          value: function isPromotion() {
            return this.flags.indexOf(FLAGS["PROMOTION"]) > -1;
          }
        }, {
          key: "isEnPassant",
          value: function isEnPassant() {
            return this.flags.indexOf(FLAGS["EP_CAPTURE"]) > -1;
          }
        }, {
          key: "isKingsideCastle",
          value: function isKingsideCastle() {
            return this.flags.indexOf(FLAGS["KSIDE_CASTLE"]) > -1;
          }
        }, {
          key: "isQueensideCastle",
          value: function isQueensideCastle() {
            return this.flags.indexOf(FLAGS["QSIDE_CASTLE"]) > -1;
          }
        }, {
          key: "isBigPawn",
          value: function isBigPawn() {
            return this.flags.indexOf(FLAGS["BIG_PAWN"]) > -1;
          }
        }]);
      }();
      var EMPTY = -1;
      var FLAGS = {
        NORMAL: "n",
        CAPTURE: "c",
        BIG_PAWN: "b",
        EP_CAPTURE: "e",
        PROMOTION: "p",
        KSIDE_CASTLE: "k",
        QSIDE_CASTLE: "q",
        NULL_MOVE: "-"
      };
      var SQUARES = ["a8", "b8", "c8", "d8", "e8", "f8", "g8", "h8", "a7", "b7", "c7", "d7", "e7", "f7", "g7", "h7", "a6", "b6", "c6", "d6", "e6", "f6", "g6", "h6", "a5", "b5", "c5", "d5", "e5", "f5", "g5", "h5", "a4", "b4", "c4", "d4", "e4", "f4", "g4", "h4", "a3", "b3", "c3", "d3", "e3", "f3", "g3", "h3", "a2", "b2", "c2", "d2", "e2", "f2", "g2", "h2", "a1", "b1", "c1", "d1", "e1", "f1", "g1", "h1"];
      var BITS = {
        NORMAL: 1,
        CAPTURE: 2,
        BIG_PAWN: 4,
        EP_CAPTURE: 8,
        PROMOTION: 16,
        KSIDE_CASTLE: 32,
        QSIDE_CASTLE: 64,
        NULL_MOVE: 128
      };
      var SEVEN_TAG_ROSTER = {
        Event: "?",
        Site: "?",
        Date: "????.??.??",
        Round: "?",
        White: "?",
        Black: "?",
        Result: "*"
      };
      var SUPLEMENTAL_TAGS = {
        WhiteTitle: null,
        BlackTitle: null,
        WhiteElo: null,
        BlackElo: null,
        WhiteUSCF: null,
        BlackUSCF: null,
        WhiteNA: null,
        BlackNA: null,
        WhiteType: null,
        BlackType: null,
        EventDate: null,
        EventSponsor: null,
        Section: null,
        Stage: null,
        Board: null,
        Opening: null,
        Variation: null,
        SubVariation: null,
        ECO: null,
        NIC: null,
        Time: null,
        UTCTime: null,
        UTCDate: null,
        TimeControl: null,
        SetUp: null,
        FEN: null,
        Termination: null,
        Annotator: null,
        Mode: null,
        PlyCount: null
      };
      var HEADER_TEMPLATE = __spreadValues(__spreadValues({}, SEVEN_TAG_ROSTER), SUPLEMENTAL_TAGS);
      var Ox88 = {
        a8: 0,
        b8: 1,
        c8: 2,
        d8: 3,
        e8: 4,
        f8: 5,
        g8: 6,
        h8: 7,
        a7: 16,
        b7: 17,
        c7: 18,
        d7: 19,
        e7: 20,
        f7: 21,
        g7: 22,
        h7: 23,
        a6: 32,
        b6: 33,
        c6: 34,
        d6: 35,
        e6: 36,
        f6: 37,
        g6: 38,
        h6: 39,
        a5: 48,
        b5: 49,
        c5: 50,
        d5: 51,
        e5: 52,
        f5: 53,
        g5: 54,
        h5: 55,
        a4: 64,
        b4: 65,
        c4: 66,
        d4: 67,
        e4: 68,
        f4: 69,
        g4: 70,
        h4: 71,
        a3: 80,
        b3: 81,
        c3: 82,
        d3: 83,
        e3: 84,
        f3: 85,
        g3: 86,
        h3: 87,
        a2: 96,
        b2: 97,
        c2: 98,
        d2: 99,
        e2: 100,
        f2: 101,
        g2: 102,
        h2: 103,
        a1: 112,
        b1: 113,
        c1: 114,
        d1: 115,
        e1: 116,
        f1: 117,
        g1: 118,
        h1: 119
      };
      var PAWN_OFFSETS = {
        b: [16, 32, 17, 15],
        w: [-16, -32, -17, -15]
      };
      var PIECE_OFFSETS = {
        n: [-18, -33, -31, -14, 18, 33, 31, 14],
        b: [-17, -15, 17, 15],
        r: [-16, 1, 16, -1],
        q: [-17, -16, -15, 1, 17, 16, 15, -1],
        k: [-17, -16, -15, 1, 17, 16, 15, -1]
      };
      var ATTACKS = [20, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 20, 0, 0, 20, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 20, 0, 0, 0, 0, 20, 0, 0, 0, 0, 24, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 24, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 20, 0, 0, 24, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 2, 24, 2, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 53, 56, 53, 2, 0, 0, 0, 0, 0, 0, 24, 24, 24, 24, 24, 24, 56, 0, 56, 24, 24, 24, 24, 24, 24, 0, 0, 0, 0, 0, 0, 2, 53, 56, 53, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 2, 24, 2, 20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 0, 0, 24, 0, 0, 20, 0, 0, 0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 24, 0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 20, 0, 0, 0, 0, 24, 0, 0, 0, 0, 20, 0, 0, 0, 0, 20, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 20, 0, 0, 20, 0, 0, 0, 0, 0, 0, 24, 0, 0, 0, 0, 0, 0, 20];
      var RAYS = [17, 0, 0, 0, 0, 0, 0, 16, 0, 0, 0, 0, 0, 0, 15, 0, 0, 17, 0, 0, 0, 0, 0, 16, 0, 0, 0, 0, 0, 15, 0, 0, 0, 0, 17, 0, 0, 0, 0, 16, 0, 0, 0, 0, 15, 0, 0, 0, 0, 0, 0, 17, 0, 0, 0, 16, 0, 0, 0, 15, 0, 0, 0, 0, 0, 0, 0, 0, 17, 0, 0, 16, 0, 0, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 17, 0, 16, 0, 15, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 17, 16, 15, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, -1, -1, -1, -1, -1, -1, -1, 0, 0, 0, 0, 0, 0, 0, -15, -16, -17, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -15, 0, -16, 0, -17, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -15, 0, 0, -16, 0, 0, -17, 0, 0, 0, 0, 0, 0, 0, 0, -15, 0, 0, 0, -16, 0, 0, 0, -17, 0, 0, 0, 0, 0, 0, -15, 0, 0, 0, 0, -16, 0, 0, 0, 0, -17, 0, 0, 0, 0, -15, 0, 0, 0, 0, 0, -16, 0, 0, 0, 0, 0, -17, 0, 0, -15, 0, 0, 0, 0, 0, 0, -16, 0, 0, 0, 0, 0, 0, -17];
      var PIECE_MASKS = {
        p: 1,
        n: 2,
        b: 4,
        r: 8,
        q: 16,
        k: 32
      };
      var SYMBOLS = "pnbrqkPNBRQK";
      var PROMOTIONS = [KNIGHT, BISHOP, ROOK, QUEEN];
      var RANK_1 = 7;
      var RANK_2 = 6;
      var RANK_7 = 1;
      var RANK_8 = 0;
      var SIDES = _defineProperty(_defineProperty({}, KING, BITS.KSIDE_CASTLE), QUEEN, BITS.QSIDE_CASTLE);
      var ROOKS = {
        w: [{
          square: Ox88.a1,
          flag: BITS.QSIDE_CASTLE
        }, {
          square: Ox88.h1,
          flag: BITS.KSIDE_CASTLE
        }],
        b: [{
          square: Ox88.a8,
          flag: BITS.QSIDE_CASTLE
        }, {
          square: Ox88.h8,
          flag: BITS.KSIDE_CASTLE
        }]
      };
      var SECOND_RANK = {
        b: RANK_7,
        w: RANK_2
      };
      var SAN_NULLMOVE = "--";
      function rank(square) {
        return square >> 4;
      }
      function file(square) {
        return square & 15;
      }
      function isDigit(c) {
        return "0123456789".indexOf(c) !== -1;
      }
      function algebraic(square) {
        var f = file(square);
        var r = rank(square);
        return "abcdefgh".substring(f, f + 1) + "87654321".substring(r, r + 1);
      }
      function swapColor(color) {
        return color === WHITE ? BLACK : WHITE;
      }
      function validateFen(fen) {
        var tokens = fen.split(/\s+/);
        if (tokens.length !== 6) {
          return {
            ok: false,
            error: "Invalid FEN: must contain six space-delimited fields"
          };
        }
        var moveNumber = parseInt(tokens[5], 10);
        if (isNaN(moveNumber) || moveNumber <= 0) {
          return {
            ok: false,
            error: "Invalid FEN: move number must be a positive integer"
          };
        }
        var halfMoves = parseInt(tokens[4], 10);
        if (isNaN(halfMoves) || halfMoves < 0) {
          return {
            ok: false,
            error: "Invalid FEN: half move counter number must be a non-negative integer"
          };
        }
        if (!/^(-|[abcdefgh][36])$/.test(tokens[3])) {
          return {
            ok: false,
            error: "Invalid FEN: en-passant square is invalid"
          };
        }
        if (/[^kKqQ-]/.test(tokens[2])) {
          return {
            ok: false,
            error: "Invalid FEN: castling availability is invalid"
          };
        }
        if (!/^(w|b)$/.test(tokens[1])) {
          return {
            ok: false,
            error: "Invalid FEN: side-to-move is invalid"
          };
        }
        var rows = tokens[0].split("/");
        if (rows.length !== 8) {
          return {
            ok: false,
            error: "Invalid FEN: piece data does not contain 8 '/'-delimited rows"
          };
        }
        for (var i = 0; i < rows.length; i++) {
          var sumFields = 0;
          var previousWasNumber = false;
          for (var k = 0; k < rows[i].length; k++) {
            if (isDigit(rows[i][k])) {
              if (previousWasNumber) {
                return {
                  ok: false,
                  error: "Invalid FEN: piece data is invalid (consecutive number)"
                };
              }
              sumFields += parseInt(rows[i][k], 10);
              previousWasNumber = true;
            } else {
              if (!/^[prnbqkPRNBQK]$/.test(rows[i][k])) {
                return {
                  ok: false,
                  error: "Invalid FEN: piece data is invalid (invalid piece)"
                };
              }
              sumFields += 1;
              previousWasNumber = false;
            }
          }
          if (sumFields !== 8) {
            return {
              ok: false,
              error: "Invalid FEN: piece data is invalid (too many squares in rank)"
            };
          }
        }
        if (tokens[3][1] == "3" && tokens[1] == "w" || tokens[3][1] == "6" && tokens[1] == "b") {
          return {
            ok: false,
            error: "Invalid FEN: illegal en-passant square"
          };
        }
        var kings = [{
          color: "white",
          regex: /K/g
        }, {
          color: "black",
          regex: /k/g
        }];
        for (var _i2 = 0, _kings = kings; _i2 < _kings.length; _i2++) {
          var _kings$_i = _kings[_i2],
            color = _kings$_i.color,
            regex = _kings$_i.regex;
          if (!regex.test(tokens[0])) {
            return {
              ok: false,
              error: "Invalid FEN: missing ".concat(color, " king")
            };
          }
          if ((tokens[0].match(regex) || []).length > 1) {
            return {
              ok: false,
              error: "Invalid FEN: too many ".concat(color, " kings")
            };
          }
        }
        if (Array.from(rows[0] + rows[7]).some(function (char) {
          return char.toUpperCase() === "P";
        })) {
          return {
            ok: false,
            error: "Invalid FEN: some pawns are on the edge rows"
          };
        }
        return {
          ok: true
        };
      }
      function getDisambiguator(move, moves) {
        var from = move.from;
        var to = move.to;
        var piece = move.piece;
        var ambiguities = 0;
        var sameRank = 0;
        var sameFile = 0;
        for (var i = 0, len = moves.length; i < len; i++) {
          var ambigFrom = moves[i].from;
          var ambigTo = moves[i].to;
          var ambigPiece = moves[i].piece;
          if (piece === ambigPiece && from !== ambigFrom && to === ambigTo) {
            ambiguities++;
            if (rank(from) === rank(ambigFrom)) {
              sameRank++;
            }
            if (file(from) === file(ambigFrom)) {
              sameFile++;
            }
          }
        }
        if (ambiguities > 0) {
          if (sameRank > 0 && sameFile > 0) {
            return algebraic(from);
          } else if (sameFile > 0) {
            return algebraic(from).charAt(1);
          } else {
            return algebraic(from).charAt(0);
          }
        }
        return "";
      }
      function addMove(moves, color, from, to, piece) {
        var captured = arguments.length > 5 && arguments[5] !== undefined ? arguments[5] : void 0;
        var flags = arguments.length > 6 && arguments[6] !== undefined ? arguments[6] : BITS.NORMAL;
        var r = rank(to);
        if (piece === PAWN && (r === RANK_1 || r === RANK_8)) {
          for (var i = 0; i < PROMOTIONS.length; i++) {
            var promotion = PROMOTIONS[i];
            moves.push({
              color: color,
              from: from,
              to: to,
              piece: piece,
              captured: captured,
              promotion: promotion,
              flags: flags | BITS.PROMOTION
            });
          }
        } else {
          moves.push({
            color: color,
            from: from,
            to: to,
            piece: piece,
            captured: captured,
            flags: flags
          });
        }
      }
      function inferPieceType(san) {
        var pieceType = san.charAt(0);
        if (pieceType >= "a" && pieceType <= "h") {
          var matches = san.match(/[a-h]\d.*[a-h]\d/);
          if (matches) {
            return void 0;
          }
          return PAWN;
        }
        pieceType = pieceType.toLowerCase();
        if (pieceType === "o") {
          return KING;
        }
        return pieceType;
      }
      function strippedSan(move) {
        return move.replace(/=/, "").replace(/[+#]?[?!]*$/, "");
      }
      var Chess = /*#__PURE__*/function () {
        function Chess() {
          var fen = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : DEFAULT_POSITION;
          var _ref = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {},
            _ref$skipValidation = _ref.skipValidation,
            skipValidation = _ref$skipValidation === void 0 ? false : _ref$skipValidation;
          _classCallCheck(this, Chess);
          __publicField(this, "_board", new Array(128));
          __publicField(this, "_turn", WHITE);
          __publicField(this, "_header", {});
          __publicField(this, "_kings", {
            w: EMPTY,
            b: EMPTY
          });
          __publicField(this, "_epSquare", -1);
          __publicField(this, "_halfMoves", 0);
          __publicField(this, "_moveNumber", 0);
          __publicField(this, "_history", []);
          __publicField(this, "_comments", {});
          __publicField(this, "_castling", {
            w: 0,
            b: 0
          });
          __publicField(this, "_hash", /* @__PURE__ */BigInt("0"));
          // tracks number of times a position has been seen for repetition checking
          __publicField(this, "_positionCount", /* @__PURE__ */new Map());
          this.load(fen, {
            skipValidation: skipValidation
          });
        }
        return _createClass(Chess, [{
          key: "clear",
          value: function clear() {
            var _ref2 = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {},
              _ref2$preserveHeaders = _ref2.preserveHeaders,
              preserveHeaders = _ref2$preserveHeaders === void 0 ? false : _ref2$preserveHeaders;
            this._board = new Array(128);
            this._kings = {
              w: EMPTY,
              b: EMPTY
            };
            this._turn = WHITE;
            this._castling = {
              w: 0,
              b: 0
            };
            this._epSquare = EMPTY;
            this._halfMoves = 0;
            this._moveNumber = 1;
            this._history = [];
            this._comments = {};
            this._header = preserveHeaders ? this._header : __spreadValues({}, HEADER_TEMPLATE);
            this._hash = this._computeHash();
            this._positionCount = /* @__PURE__ */new Map();
            this._header["SetUp"] = null;
            this._header["FEN"] = null;
          }
        }, {
          key: "load",
          value: function load(fen) {
            var _ref3 = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {},
              _ref3$skipValidation = _ref3.skipValidation,
              skipValidation = _ref3$skipValidation === void 0 ? false : _ref3$skipValidation,
              _ref3$preserveHeaders = _ref3.preserveHeaders,
              preserveHeaders = _ref3$preserveHeaders === void 0 ? false : _ref3$preserveHeaders;
            var tokens = fen.split(/\s+/);
            if (tokens.length >= 2 && tokens.length < 6) {
              var adjustments = ["-", "-", "0", "1"];
              fen = tokens.concat(adjustments.slice(-(6 - tokens.length))).join(" ");
            }
            tokens = fen.split(/\s+/);
            if (!skipValidation) {
              var _validateFen = validateFen(fen),
                ok = _validateFen.ok,
                error = _validateFen.error;
              if (!ok) {
                throw new Error(error);
              }
            }
            var position = tokens[0];
            var square = 0;
            this.clear({
              preserveHeaders: preserveHeaders
            });
            for (var i = 0; i < position.length; i++) {
              var piece = position.charAt(i);
              if (piece === "/") {
                square += 8;
              } else if (isDigit(piece)) {
                square += parseInt(piece, 10);
              } else {
                var color = piece < "a" ? WHITE : BLACK;
                this._put({
                  type: piece.toLowerCase(),
                  color: color
                }, algebraic(square));
                square++;
              }
            }
            this._turn = tokens[1];
            if (tokens[2].indexOf("K") > -1) {
              this._castling.w |= BITS.KSIDE_CASTLE;
            }
            if (tokens[2].indexOf("Q") > -1) {
              this._castling.w |= BITS.QSIDE_CASTLE;
            }
            if (tokens[2].indexOf("k") > -1) {
              this._castling.b |= BITS.KSIDE_CASTLE;
            }
            if (tokens[2].indexOf("q") > -1) {
              this._castling.b |= BITS.QSIDE_CASTLE;
            }
            this._epSquare = tokens[3] === "-" ? EMPTY : Ox88[tokens[3]];
            this._halfMoves = parseInt(tokens[4], 10);
            this._moveNumber = parseInt(tokens[5], 10);
            this._hash = this._computeHash();
            this._updateSetup(fen);
            this._incPositionCount();
          }
        }, {
          key: "fen",
          value: function fen() {
            var _ref4 = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {},
              _ref4$forceEnpassantS = _ref4.forceEnpassantSquare,
              forceEnpassantSquare = _ref4$forceEnpassantS === void 0 ? false : _ref4$forceEnpassantS;
            var _a, _b;
            var empty = 0;
            var fen = "";
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              if (this._board[i]) {
                if (empty > 0) {
                  fen += empty;
                  empty = 0;
                }
                var _this$_board$i = this._board[i],
                  color = _this$_board$i.color,
                  piece = _this$_board$i.type;
                fen += color === WHITE ? piece.toUpperCase() : piece.toLowerCase();
              } else {
                empty++;
              }
              if (i + 1 & 136) {
                if (empty > 0) {
                  fen += empty;
                }
                if (i !== Ox88.h1) {
                  fen += "/";
                }
                empty = 0;
                i += 8;
              }
            }
            var castling = "";
            if (this._castling[WHITE] & BITS.KSIDE_CASTLE) {
              castling += "K";
            }
            if (this._castling[WHITE] & BITS.QSIDE_CASTLE) {
              castling += "Q";
            }
            if (this._castling[BLACK] & BITS.KSIDE_CASTLE) {
              castling += "k";
            }
            if (this._castling[BLACK] & BITS.QSIDE_CASTLE) {
              castling += "q";
            }
            castling = castling || "-";
            var epSquare = "-";
            if (this._epSquare !== EMPTY) {
              if (forceEnpassantSquare) {
                epSquare = algebraic(this._epSquare);
              } else {
                var bigPawnSquare = this._epSquare + (this._turn === WHITE ? 16 : -16);
                var squares = [bigPawnSquare + 1, bigPawnSquare - 1];
                for (var _i3 = 0, _squares = squares; _i3 < _squares.length; _i3++) {
                  var square = _squares[_i3];
                  if (square & 136) {
                    continue;
                  }
                  var _color = this._turn;
                  if (((_a = this._board[square]) == null ? void 0 : _a.color) === _color && ((_b = this._board[square]) == null ? void 0 : _b.type) === PAWN) {
                    this._makeMove({
                      color: _color,
                      from: square,
                      to: this._epSquare,
                      piece: PAWN,
                      captured: PAWN,
                      flags: BITS.EP_CAPTURE
                    });
                    var isLegal = !this._isKingAttacked(_color);
                    this._undoMove();
                    if (isLegal) {
                      epSquare = algebraic(this._epSquare);
                      break;
                    }
                  }
                }
              }
            }
            return [fen, this._turn, castling, epSquare, this._halfMoves, this._moveNumber].join(" ");
          }
        }, {
          key: "_pieceKey",
          value: function _pieceKey(i) {
            if (!this._board[i]) {
              return /* @__PURE__ */BigInt("0");
            }
            var _this$_board$i2 = this._board[i],
              color = _this$_board$i2.color,
              type = _this$_board$i2.type;
            var colorIndex = {
              w: 0,
              b: 1
            }[color];
            var typeIndex = {
              p: 0,
              n: 1,
              b: 2,
              r: 3,
              q: 4,
              k: 5
            }[type];
            return PIECE_KEYS[colorIndex][typeIndex][i];
          }
        }, {
          key: "_epKey",
          value: function _epKey() {
            return this._epSquare === EMPTY ? /* @__PURE__ */BigInt("0") : EP_KEYS[this._epSquare & 7];
          }
        }, {
          key: "_castlingKey",
          value: function _castlingKey() {
            var index = this._castling.w >> 5 | this._castling.b >> 3;
            return CASTLING_KEYS[index];
          }
        }, {
          key: "_computeHash",
          value: function _computeHash() {
            var hash = /* @__PURE__ */BigInt("0");
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              if (i & 136) {
                i += 7;
                continue;
              }
              if (this._board[i]) {
                hash ^= this._pieceKey(i);
              }
            }
            hash ^= this._epKey();
            hash ^= this._castlingKey();
            if (this._turn === "b") {
              hash ^= SIDE_KEY;
            }
            return hash;
          }
          /*
           * Called when the initial board setup is changed with put() or remove().
           * modifies the SetUp and FEN properties of the header object. If the FEN
           * is equal to the default position, the SetUp and FEN are deleted the setup
           * is only updated if history.length is zero, ie moves haven't been made.
           */
        }, {
          key: "_updateSetup",
          value: function _updateSetup(fen) {
            if (this._history.length > 0) return;
            if (fen !== DEFAULT_POSITION) {
              this._header["SetUp"] = "1";
              this._header["FEN"] = fen;
            } else {
              this._header["SetUp"] = null;
              this._header["FEN"] = null;
            }
          }
        }, {
          key: "reset",
          value: function reset() {
            this.load(DEFAULT_POSITION);
          }
        }, {
          key: "get",
          value: function get(square) {
            return this._board[Ox88[square]];
          }
        }, {
          key: "findPiece",
          value: function findPiece(piece) {
            var _a;
            var squares = [];
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              if (i & 136) {
                i += 7;
                continue;
              }
              if (!this._board[i] || ((_a = this._board[i]) == null ? void 0 : _a.color) !== piece.color) {
                continue;
              }
              if (this._board[i].color === piece.color && this._board[i].type === piece.type) {
                squares.push(algebraic(i));
              }
            }
            return squares;
          }
        }, {
          key: "put",
          value: function put(_ref5, square) {
            var type = _ref5.type,
              color = _ref5.color;
            if (this._put({
              type: type,
              color: color
            }, square)) {
              this._updateCastlingRights();
              this._updateEnPassantSquare();
              this._updateSetup(this.fen());
              return true;
            }
            return false;
          }
        }, {
          key: "_set",
          value: function _set(sq, piece) {
            this._hash ^= this._pieceKey(sq);
            this._board[sq] = piece;
            this._hash ^= this._pieceKey(sq);
          }
        }, {
          key: "_put",
          value: function _put(_ref6, square) {
            var type = _ref6.type,
              color = _ref6.color;
            if (SYMBOLS.indexOf(type.toLowerCase()) === -1) {
              return false;
            }
            if (!(square in Ox88)) {
              return false;
            }
            var sq = Ox88[square];
            if (type == KING && !(this._kings[color] == EMPTY || this._kings[color] == sq)) {
              return false;
            }
            var currentPieceOnSquare = this._board[sq];
            if (currentPieceOnSquare && currentPieceOnSquare.type === KING) {
              this._kings[currentPieceOnSquare.color] = EMPTY;
            }
            this._set(sq, {
              type: type,
              color: color
            });
            if (type === KING) {
              this._kings[color] = sq;
            }
            return true;
          }
        }, {
          key: "_clear",
          value: function _clear(sq) {
            this._hash ^= this._pieceKey(sq);
            delete this._board[sq];
          }
        }, {
          key: "remove",
          value: function remove(square) {
            var piece = this.get(square);
            this._clear(Ox88[square]);
            if (piece && piece.type === KING) {
              this._kings[piece.color] = EMPTY;
            }
            this._updateCastlingRights();
            this._updateEnPassantSquare();
            this._updateSetup(this.fen());
            return piece;
          }
        }, {
          key: "_updateCastlingRights",
          value: function _updateCastlingRights() {
            var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
            this._hash ^= this._castlingKey();
            var whiteKingInPlace = ((_a = this._board[Ox88.e1]) == null ? void 0 : _a.type) === KING && ((_b = this._board[Ox88.e1]) == null ? void 0 : _b.color) === WHITE;
            var blackKingInPlace = ((_c = this._board[Ox88.e8]) == null ? void 0 : _c.type) === KING && ((_d = this._board[Ox88.e8]) == null ? void 0 : _d.color) === BLACK;
            if (!whiteKingInPlace || ((_e = this._board[Ox88.a1]) == null ? void 0 : _e.type) !== ROOK || ((_f = this._board[Ox88.a1]) == null ? void 0 : _f.color) !== WHITE) {
              this._castling.w &= -65;
            }
            if (!whiteKingInPlace || ((_g = this._board[Ox88.h1]) == null ? void 0 : _g.type) !== ROOK || ((_h = this._board[Ox88.h1]) == null ? void 0 : _h.color) !== WHITE) {
              this._castling.w &= -33;
            }
            if (!blackKingInPlace || ((_i = this._board[Ox88.a8]) == null ? void 0 : _i.type) !== ROOK || ((_j = this._board[Ox88.a8]) == null ? void 0 : _j.color) !== BLACK) {
              this._castling.b &= -65;
            }
            if (!blackKingInPlace || ((_k = this._board[Ox88.h8]) == null ? void 0 : _k.type) !== ROOK || ((_l = this._board[Ox88.h8]) == null ? void 0 : _l.color) !== BLACK) {
              this._castling.b &= -33;
            }
            this._hash ^= this._castlingKey();
          }
        }, {
          key: "_updateEnPassantSquare",
          value: function _updateEnPassantSquare() {
            var _this = this;
            var _a, _b;
            if (this._epSquare === EMPTY) {
              return;
            }
            var startSquare = this._epSquare + (this._turn === WHITE ? -16 : 16);
            var currentSquare = this._epSquare + (this._turn === WHITE ? 16 : -16);
            var attackers = [currentSquare + 1, currentSquare - 1];
            if (this._board[startSquare] !== null || this._board[this._epSquare] !== null || ((_a = this._board[currentSquare]) == null ? void 0 : _a.color) !== swapColor(this._turn) || ((_b = this._board[currentSquare]) == null ? void 0 : _b.type) !== PAWN) {
              this._hash ^= this._epKey();
              this._epSquare = EMPTY;
              return;
            }
            var canCapture = function canCapture(square) {
              var _a2, _b2;
              return !(square & 136) && ((_a2 = _this._board[square]) == null ? void 0 : _a2.color) === _this._turn && ((_b2 = _this._board[square]) == null ? void 0 : _b2.type) === PAWN;
            };
            if (!attackers.some(canCapture)) {
              this._hash ^= this._epKey();
              this._epSquare = EMPTY;
            }
          }
        }, {
          key: "_attacked",
          value: function _attacked(color, square, verbose) {
            var attackers = [];
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              if (i & 136) {
                i += 7;
                continue;
              }
              if (this._board[i] === void 0 || this._board[i].color !== color) {
                continue;
              }
              var piece = this._board[i];
              var difference = i - square;
              if (difference === 0) {
                continue;
              }
              var index = difference + 119;
              if (ATTACKS[index] & PIECE_MASKS[piece.type]) {
                if (piece.type === PAWN) {
                  if (difference > 0 && piece.color === WHITE || difference <= 0 && piece.color === BLACK) {
                    if (!verbose) {
                      return true;
                    } else {
                      attackers.push(algebraic(i));
                    }
                  }
                  continue;
                }
                if (piece.type === "n" || piece.type === "k") {
                  if (!verbose) {
                    return true;
                  } else {
                    attackers.push(algebraic(i));
                    continue;
                  }
                }
                var offset = RAYS[index];
                var j = i + offset;
                var blocked = false;
                while (j !== square) {
                  if (this._board[j] != null) {
                    blocked = true;
                    break;
                  }
                  j += offset;
                }
                if (!blocked) {
                  if (!verbose) {
                    return true;
                  } else {
                    attackers.push(algebraic(i));
                    continue;
                  }
                }
              }
            }
            if (verbose) {
              return attackers;
            } else {
              return false;
            }
          }
        }, {
          key: "attackers",
          value: function attackers(square, attackedBy) {
            if (!attackedBy) {
              return this._attacked(this._turn, Ox88[square], true);
            } else {
              return this._attacked(attackedBy, Ox88[square], true);
            }
          }
        }, {
          key: "_isKingAttacked",
          value: function _isKingAttacked(color) {
            var square = this._kings[color];
            return square === -1 ? false : this._attacked(swapColor(color), square);
          }
        }, {
          key: "hash",
          value: function hash() {
            return this._hash.toString(16);
          }
        }, {
          key: "isAttacked",
          value: function isAttacked(square, attackedBy) {
            return this._attacked(attackedBy, Ox88[square]);
          }
        }, {
          key: "isCheck",
          value: function isCheck() {
            return this._isKingAttacked(this._turn);
          }
        }, {
          key: "inCheck",
          value: function inCheck() {
            return this.isCheck();
          }
        }, {
          key: "isCheckmate",
          value: function isCheckmate() {
            return this.isCheck() && this._moves().length === 0;
          }
        }, {
          key: "isStalemate",
          value: function isStalemate() {
            return !this.isCheck() && this._moves().length === 0;
          }
        }, {
          key: "isInsufficientMaterial",
          value: function isInsufficientMaterial() {
            var pieces = {
              b: 0,
              n: 0,
              r: 0,
              q: 0,
              k: 0,
              p: 0
            };
            var bishops = [];
            var numPieces = 0;
            var squareColor = 0;
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              squareColor = (squareColor + 1) % 2;
              if (i & 136) {
                i += 7;
                continue;
              }
              var piece = this._board[i];
              if (piece) {
                pieces[piece.type] = piece.type in pieces ? pieces[piece.type] + 1 : 1;
                if (piece.type === BISHOP) {
                  bishops.push(squareColor);
                }
                numPieces++;
              }
            }
            if (numPieces === 2) {
              return true;
            } else if (
            // k vs. kn .... or .... k vs. kb
            numPieces === 3 && (pieces[BISHOP] === 1 || pieces[KNIGHT] === 1)) {
              return true;
            } else if (numPieces === pieces[BISHOP] + 2) {
              var sum = 0;
              var len = bishops.length;
              for (var _i4 = 0; _i4 < len; _i4++) {
                sum += bishops[_i4];
              }
              if (sum === 0 || sum === len) {
                return true;
              }
            }
            return false;
          }
        }, {
          key: "isThreefoldRepetition",
          value: function isThreefoldRepetition() {
            return this._getPositionCount(this._hash) >= 3;
          }
        }, {
          key: "isDrawByFiftyMoves",
          value: function isDrawByFiftyMoves() {
            return this._halfMoves >= 100;
          }
        }, {
          key: "isDraw",
          value: function isDraw() {
            return this.isDrawByFiftyMoves() || this.isStalemate() || this.isInsufficientMaterial() || this.isThreefoldRepetition();
          }
        }, {
          key: "isGameOver",
          value: function isGameOver() {
            return this.isCheckmate() || this.isDraw();
          }
        }, {
          key: "moves",
          value: function moves() {
            var _this2 = this;
            var _ref7 = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {},
              _ref7$verbose = _ref7.verbose,
              verbose = _ref7$verbose === void 0 ? false : _ref7$verbose,
              _ref7$square = _ref7.square,
              square = _ref7$square === void 0 ? void 0 : _ref7$square,
              _ref7$piece = _ref7.piece,
              piece = _ref7$piece === void 0 ? void 0 : _ref7$piece;
            var moves = this._moves({
              square: square,
              piece: piece
            });
            if (verbose) {
              return moves.map(function (move) {
                return new Move(_this2, move);
              });
            } else {
              return moves.map(function (move) {
                return _this2._moveToSan(move, moves);
              });
            }
          }
        }, {
          key: "_moves",
          value: function _moves() {
            var _ref8 = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {},
              _ref8$legal = _ref8.legal,
              legal = _ref8$legal === void 0 ? true : _ref8$legal,
              _ref8$piece = _ref8.piece,
              piece = _ref8$piece === void 0 ? void 0 : _ref8$piece,
              _ref8$square = _ref8.square,
              square = _ref8$square === void 0 ? void 0 : _ref8$square;
            var _a;
            var forSquare = square ? square.toLowerCase() : void 0;
            var forPiece = piece == null ? void 0 : piece.toLowerCase();
            var moves = [];
            var us = this._turn;
            var them = swapColor(us);
            var firstSquare = Ox88.a8;
            var lastSquare = Ox88.h1;
            var singleSquare = false;
            if (forSquare) {
              if (!(forSquare in Ox88)) {
                return [];
              } else {
                firstSquare = lastSquare = Ox88[forSquare];
                singleSquare = true;
              }
            }
            for (var from = firstSquare; from <= lastSquare; from++) {
              if (from & 136) {
                from += 7;
                continue;
              }
              if (!this._board[from] || this._board[from].color === them) {
                continue;
              }
              var type = this._board[from].type;
              var to = void 0;
              if (type === PAWN) {
                if (forPiece && forPiece !== type) continue;
                to = from + PAWN_OFFSETS[us][0];
                if (!this._board[to]) {
                  addMove(moves, us, from, to, PAWN);
                  to = from + PAWN_OFFSETS[us][1];
                  if (SECOND_RANK[us] === rank(from) && !this._board[to]) {
                    addMove(moves, us, from, to, PAWN, void 0, BITS.BIG_PAWN);
                  }
                }
                for (var j = 2; j < 4; j++) {
                  to = from + PAWN_OFFSETS[us][j];
                  if (to & 136) continue;
                  if (((_a = this._board[to]) == null ? void 0 : _a.color) === them) {
                    addMove(moves, us, from, to, PAWN, this._board[to].type, BITS.CAPTURE);
                  } else if (to === this._epSquare) {
                    addMove(moves, us, from, to, PAWN, PAWN, BITS.EP_CAPTURE);
                  }
                }
              } else {
                if (forPiece && forPiece !== type) continue;
                for (var _j2 = 0, len = PIECE_OFFSETS[type].length; _j2 < len; _j2++) {
                  var offset = PIECE_OFFSETS[type][_j2];
                  to = from;
                  while (true) {
                    to += offset;
                    if (to & 136) break;
                    if (!this._board[to]) {
                      addMove(moves, us, from, to, type);
                    } else {
                      if (this._board[to].color === us) break;
                      addMove(moves, us, from, to, type, this._board[to].type, BITS.CAPTURE);
                      break;
                    }
                    if (type === KNIGHT || type === KING) break;
                  }
                }
              }
            }
            if (forPiece === void 0 || forPiece === KING) {
              if (!singleSquare || lastSquare === this._kings[us]) {
                if (this._castling[us] & BITS.KSIDE_CASTLE) {
                  var castlingFrom = this._kings[us];
                  var castlingTo = castlingFrom + 2;
                  if (!this._board[castlingFrom + 1] && !this._board[castlingTo] && !this._attacked(them, this._kings[us]) && !this._attacked(them, castlingFrom + 1) && !this._attacked(them, castlingTo)) {
                    addMove(moves, us, this._kings[us], castlingTo, KING, void 0, BITS.KSIDE_CASTLE);
                  }
                }
                if (this._castling[us] & BITS.QSIDE_CASTLE) {
                  var _castlingFrom = this._kings[us];
                  var _castlingTo = _castlingFrom - 2;
                  if (!this._board[_castlingFrom - 1] && !this._board[_castlingFrom - 2] && !this._board[_castlingFrom - 3] && !this._attacked(them, this._kings[us]) && !this._attacked(them, _castlingFrom - 1) && !this._attacked(them, _castlingTo)) {
                    addMove(moves, us, this._kings[us], _castlingTo, KING, void 0, BITS.QSIDE_CASTLE);
                  }
                }
              }
            }
            if (!legal || this._kings[us] === -1) {
              return moves;
            }
            var legalMoves = [];
            for (var i = 0, _len2 = moves.length; i < _len2; i++) {
              this._makeMove(moves[i]);
              if (!this._isKingAttacked(us)) {
                legalMoves.push(moves[i]);
              }
              this._undoMove();
            }
            return legalMoves;
          }
        }, {
          key: "move",
          value: function move(_move) {
            var _ref9 = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {},
              _ref9$strict = _ref9.strict,
              strict = _ref9$strict === void 0 ? false : _ref9$strict;
            var moveObj = null;
            if (typeof _move === "string") {
              moveObj = this._moveFromSan(_move, strict);
            } else if (_move === null) {
              moveObj = this._moveFromSan(SAN_NULLMOVE, strict);
            } else if (_typeof(_move) === "object") {
              var moves = this._moves();
              for (var i = 0, len = moves.length; i < len; i++) {
                if (_move.from === algebraic(moves[i].from) && _move.to === algebraic(moves[i].to) && (!("promotion" in moves[i]) || _move.promotion === moves[i].promotion)) {
                  moveObj = moves[i];
                  break;
                }
              }
            }
            if (!moveObj) {
              if (typeof _move === "string") {
                throw new Error("Invalid move: ".concat(_move));
              } else {
                throw new Error("Invalid move: ".concat(JSON.stringify(_move)));
              }
            }
            if (this.isCheck() && moveObj.flags & BITS.NULL_MOVE) {
              throw new Error("Null move not allowed when in check");
            }
            var prettyMove = new Move(this, moveObj);
            this._makeMove(moveObj);
            this._incPositionCount();
            return prettyMove;
          }
        }, {
          key: "_push",
          value: function _push(move) {
            this._history.push({
              move: move,
              kings: {
                b: this._kings.b,
                w: this._kings.w
              },
              turn: this._turn,
              castling: {
                b: this._castling.b,
                w: this._castling.w
              },
              epSquare: this._epSquare,
              halfMoves: this._halfMoves,
              moveNumber: this._moveNumber
            });
          }
        }, {
          key: "_movePiece",
          value: function _movePiece(from, to) {
            this._hash ^= this._pieceKey(from);
            this._board[to] = this._board[from];
            delete this._board[from];
            this._hash ^= this._pieceKey(to);
          }
        }, {
          key: "_makeMove",
          value: function _makeMove(move) {
            var _a, _b, _c, _d;
            var us = this._turn;
            var them = swapColor(us);
            this._push(move);
            if (move.flags & BITS.NULL_MOVE) {
              if (us === BLACK) {
                this._moveNumber++;
              }
              this._halfMoves++;
              this._turn = them;
              this._epSquare = EMPTY;
              return;
            }
            this._hash ^= this._epKey();
            this._hash ^= this._castlingKey();
            if (move.captured) {
              this._hash ^= this._pieceKey(move.to);
            }
            this._movePiece(move.from, move.to);
            if (move.flags & BITS.EP_CAPTURE) {
              if (this._turn === BLACK) {
                this._clear(move.to - 16);
              } else {
                this._clear(move.to + 16);
              }
            }
            if (move.promotion) {
              this._clear(move.to);
              this._set(move.to, {
                type: move.promotion,
                color: us
              });
            }
            if (this._board[move.to].type === KING) {
              this._kings[us] = move.to;
              if (move.flags & BITS.KSIDE_CASTLE) {
                var castlingTo = move.to - 1;
                var castlingFrom = move.to + 1;
                this._movePiece(castlingFrom, castlingTo);
              } else if (move.flags & BITS.QSIDE_CASTLE) {
                var _castlingTo2 = move.to + 1;
                var _castlingFrom2 = move.to - 2;
                this._movePiece(_castlingFrom2, _castlingTo2);
              }
              this._castling[us] = 0;
            }
            if (this._castling[us]) {
              for (var i = 0, len = ROOKS[us].length; i < len; i++) {
                if (move.from === ROOKS[us][i].square && this._castling[us] & ROOKS[us][i].flag) {
                  this._castling[us] ^= ROOKS[us][i].flag;
                  break;
                }
              }
            }
            if (this._castling[them]) {
              for (var _i5 = 0, _len3 = ROOKS[them].length; _i5 < _len3; _i5++) {
                if (move.to === ROOKS[them][_i5].square && this._castling[them] & ROOKS[them][_i5].flag) {
                  this._castling[them] ^= ROOKS[them][_i5].flag;
                  break;
                }
              }
            }
            this._hash ^= this._castlingKey();
            if (move.flags & BITS.BIG_PAWN) {
              var epSquare;
              if (us === BLACK) {
                epSquare = move.to - 16;
              } else {
                epSquare = move.to + 16;
              }
              if (!(move.to - 1 & 136) && ((_a = this._board[move.to - 1]) == null ? void 0 : _a.type) === PAWN && ((_b = this._board[move.to - 1]) == null ? void 0 : _b.color) === them || !(move.to + 1 & 136) && ((_c = this._board[move.to + 1]) == null ? void 0 : _c.type) === PAWN && ((_d = this._board[move.to + 1]) == null ? void 0 : _d.color) === them) {
                this._epSquare = epSquare;
                this._hash ^= this._epKey();
              } else {
                this._epSquare = EMPTY;
              }
            } else {
              this._epSquare = EMPTY;
            }
            if (move.piece === PAWN) {
              this._halfMoves = 0;
            } else if (move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
              this._halfMoves = 0;
            } else {
              this._halfMoves++;
            }
            if (us === BLACK) {
              this._moveNumber++;
            }
            this._turn = them;
            this._hash ^= SIDE_KEY;
          }
        }, {
          key: "undo",
          value: function undo() {
            var hash = this._hash;
            var move = this._undoMove();
            if (move) {
              var prettyMove = new Move(this, move);
              this._decPositionCount(hash);
              return prettyMove;
            }
            return null;
          }
        }, {
          key: "_undoMove",
          value: function _undoMove() {
            var old = this._history.pop();
            if (old === void 0) {
              return null;
            }
            this._hash ^= this._epKey();
            this._hash ^= this._castlingKey();
            var move = old.move;
            this._kings = old.kings;
            this._turn = old.turn;
            this._castling = old.castling;
            this._epSquare = old.epSquare;
            this._halfMoves = old.halfMoves;
            this._moveNumber = old.moveNumber;
            this._hash ^= this._epKey();
            this._hash ^= this._castlingKey();
            this._hash ^= SIDE_KEY;
            var us = this._turn;
            var them = swapColor(us);
            if (move.flags & BITS.NULL_MOVE) {
              return move;
            }
            this._movePiece(move.to, move.from);
            if (move.piece) {
              this._clear(move.from);
              this._set(move.from, {
                type: move.piece,
                color: us
              });
            }
            if (move.captured) {
              if (move.flags & BITS.EP_CAPTURE) {
                var index;
                if (us === BLACK) {
                  index = move.to - 16;
                } else {
                  index = move.to + 16;
                }
                this._set(index, {
                  type: PAWN,
                  color: them
                });
              } else {
                this._set(move.to, {
                  type: move.captured,
                  color: them
                });
              }
            }
            if (move.flags & (BITS.KSIDE_CASTLE | BITS.QSIDE_CASTLE)) {
              var castlingTo, castlingFrom;
              if (move.flags & BITS.KSIDE_CASTLE) {
                castlingTo = move.to + 1;
                castlingFrom = move.to - 1;
              } else {
                castlingTo = move.to - 2;
                castlingFrom = move.to + 1;
              }
              this._movePiece(castlingFrom, castlingTo);
            }
            return move;
          }
        }, {
          key: "pgn",
          value: function pgn() {
            var _this3 = this;
            var _ref0 = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {},
              _ref0$newline = _ref0.newline,
              newline = _ref0$newline === void 0 ? "\n" : _ref0$newline,
              _ref0$maxWidth = _ref0.maxWidth,
              maxWidth = _ref0$maxWidth === void 0 ? 0 : _ref0$maxWidth;
            var result = [];
            var headerExists = false;
            for (var i in this._header) {
              var headerTag = this._header[i];
              if (headerTag) result.push("[".concat(i, " \"").concat(this._header[i], "\"]") + newline);
              headerExists = true;
            }
            if (headerExists && this._history.length) {
              result.push(newline);
            }
            var appendComment = function appendComment(moveString2) {
              var comment = _this3._comments[_this3.fen()];
              if (typeof comment !== "undefined") {
                var delimiter = moveString2.length > 0 ? " " : "";
                moveString2 = "".concat(moveString2).concat(delimiter, "{").concat(comment, "}");
              }
              return moveString2;
            };
            var reversedHistory = [];
            while (this._history.length > 0) {
              reversedHistory.push(this._undoMove());
            }
            var moves = [];
            var moveString = "";
            if (reversedHistory.length === 0) {
              moves.push(appendComment(""));
            }
            while (reversedHistory.length > 0) {
              moveString = appendComment(moveString);
              var move = reversedHistory.pop();
              if (!move) {
                break;
              }
              if (!this._history.length && move.color === "b") {
                var prefix = "".concat(this._moveNumber, ". ...");
                moveString = moveString ? "".concat(moveString, " ").concat(prefix) : prefix;
              } else if (move.color === "w") {
                if (moveString.length) {
                  moves.push(moveString);
                }
                moveString = this._moveNumber + ".";
              }
              moveString = moveString + " " + this._moveToSan(move, this._moves({
                legal: true
              }));
              this._makeMove(move);
            }
            if (moveString.length) {
              moves.push(appendComment(moveString));
            }
            moves.push(this._header.Result || "*");
            if (maxWidth === 0) {
              return result.join("") + moves.join(" ");
            }
            var strip = function strip() {
              if (result.length > 0 && result[result.length - 1] === " ") {
                result.pop();
                return true;
              }
              return false;
            };
            var wrapComment = function wrapComment(width, move) {
              var _iterator3 = _createForOfIteratorHelper(move.split(" ")),
                _step3;
              try {
                for (_iterator3.s(); !(_step3 = _iterator3.n()).done;) {
                  var token = _step3.value;
                  if (!token) {
                    continue;
                  }
                  if (width + token.length > maxWidth) {
                    while (strip()) {
                      width--;
                    }
                    result.push(newline);
                    width = 0;
                  }
                  result.push(token);
                  width += token.length;
                  result.push(" ");
                  width++;
                }
              } catch (err) {
                _iterator3.e(err);
              } finally {
                _iterator3.f();
              }
              if (strip()) {
                width--;
              }
              return width;
            };
            var currentWidth = 0;
            for (var _i6 = 0; _i6 < moves.length; _i6++) {
              if (currentWidth + moves[_i6].length > maxWidth) {
                if (moves[_i6].includes("{")) {
                  currentWidth = wrapComment(currentWidth, moves[_i6]);
                  continue;
                }
              }
              if (currentWidth + moves[_i6].length > maxWidth && _i6 !== 0) {
                if (result[result.length - 1] === " ") {
                  result.pop();
                }
                result.push(newline);
                currentWidth = 0;
              } else if (_i6 !== 0) {
                result.push(" ");
                currentWidth++;
              }
              result.push(moves[_i6]);
              currentWidth += moves[_i6].length;
            }
            return result.join("");
          }
          /**
           * @deprecated Use `setHeader` and `getHeaders` instead. This method will return null header tags (which is not what you want)
           */
        }, {
          key: "header",
          value: function header() {
            for (var _len4 = arguments.length, args = new Array(_len4), _key2 = 0; _key2 < _len4; _key2++) {
              args[_key2] = arguments[_key2];
            }
            for (var i = 0; i < args.length; i += 2) {
              if (typeof args[i] === "string" && typeof args[i + 1] === "string") {
                this._header[args[i]] = args[i + 1];
              }
            }
            return this._header;
          }
          // TODO: value validation per spec
        }, {
          key: "setHeader",
          value: function setHeader(key, value) {
            var _a;
            this._header[key] = (_a = value != null ? value : SEVEN_TAG_ROSTER[key]) != null ? _a : null;
            return this.getHeaders();
          }
        }, {
          key: "removeHeader",
          value: function removeHeader(key) {
            if (key in this._header) {
              this._header[key] = SEVEN_TAG_ROSTER[key] || null;
              return true;
            }
            return false;
          }
          // return only non-null headers (omit placemarker nulls)
        }, {
          key: "getHeaders",
          value: function getHeaders() {
            var nonNullHeaders = {};
            for (var _i7 = 0, _Object$entries = Object.entries(this._header); _i7 < _Object$entries.length; _i7++) {
              var _Object$entries$_i = _slicedToArray(_Object$entries[_i7], 2),
                key = _Object$entries$_i[0],
                value = _Object$entries$_i[1];
              if (value !== null) {
                nonNullHeaders[key] = value;
              }
            }
            return nonNullHeaders;
          }
        }, {
          key: "loadPgn",
          value: function loadPgn(pgn2) {
            var _ref1 = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {},
              _ref1$strict = _ref1.strict,
              strict = _ref1$strict === void 0 ? false : _ref1$strict,
              _ref1$newlineChar = _ref1.newlineChar,
              newlineChar = _ref1$newlineChar === void 0 ? "\r?\n" : _ref1$newlineChar;
            if (newlineChar !== "\r?\n") {
              pgn2 = pgn2.replace(new RegExp(newlineChar, "g"), "\n");
            }
            var parsedPgn = peg$parse(pgn2);
            this.reset();
            var headers = parsedPgn.headers;
            var fen = "";
            for (var key in headers) {
              if (key.toLowerCase() === "fen") {
                fen = headers[key];
              }
              this.header(key, headers[key]);
            }
            if (!strict) {
              if (fen) {
                this.load(fen, {
                  preserveHeaders: true
                });
              }
            } else {
              if (headers["SetUp"] === "1") {
                if (!("FEN" in headers)) {
                  throw new Error("Invalid PGN: FEN tag must be supplied with SetUp tag");
                }
                this.load(headers["FEN"], {
                  preserveHeaders: true
                });
              }
            }
            var node2 = parsedPgn.root;
            while (node2) {
              if (node2.move) {
                var move = this._moveFromSan(node2.move, strict);
                if (move == null) {
                  throw new Error("Invalid move in PGN: ".concat(node2.move));
                } else {
                  this._makeMove(move);
                  this._incPositionCount();
                }
              }
              if (node2.comment !== void 0) {
                this._comments[this.fen()] = node2.comment;
              }
              node2 = node2.variations[0];
            }
            var result = parsedPgn.result;
            if (result && Object.keys(this._header).length && this._header["Result"] !== result) {
              this.setHeader("Result", result);
            }
          }
          /*
           * Convert a move from 0x88 coordinates to Standard Algebraic Notation
           * (SAN)
           *
           * @param {boolean} strict Use the strict SAN parser. It will throw errors
           * on overly disambiguated moves (see below):
           *
           * r1bqkbnr/ppp2ppp/2n5/1B1pP3/4P3/8/PPPP2PP/RNBQK1NR b KQkq - 2 4
           * 4. ... Nge7 is overly disambiguated because the knight on c6 is pinned
           * 4. ... Ne7 is technically the valid SAN
           */
        }, {
          key: "_moveToSan",
          value: function _moveToSan(move, moves) {
            var output = "";
            if (move.flags & BITS.KSIDE_CASTLE) {
              output = "O-O";
            } else if (move.flags & BITS.QSIDE_CASTLE) {
              output = "O-O-O";
            } else if (move.flags & BITS.NULL_MOVE) {
              return SAN_NULLMOVE;
            } else {
              if (move.piece !== PAWN) {
                var disambiguator = getDisambiguator(move, moves);
                output += move.piece.toUpperCase() + disambiguator;
              }
              if (move.flags & (BITS.CAPTURE | BITS.EP_CAPTURE)) {
                if (move.piece === PAWN) {
                  output += algebraic(move.from)[0];
                }
                output += "x";
              }
              output += algebraic(move.to);
              if (move.promotion) {
                output += "=" + move.promotion.toUpperCase();
              }
            }
            this._makeMove(move);
            if (this.isCheck()) {
              if (this.isCheckmate()) {
                output += "#";
              } else {
                output += "+";
              }
            }
            this._undoMove();
            return output;
          }
          // convert a move from Standard Algebraic Notation (SAN) to 0x88 coordinates
        }, {
          key: "_moveFromSan",
          value: function _moveFromSan(move) {
            var strict = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : false;
            var cleanMove = strippedSan(move);
            if (!strict) {
              if (cleanMove === "0-0") {
                cleanMove = "O-O";
              } else if (cleanMove === "0-0-0") {
                cleanMove = "O-O-O";
              }
            }
            if (cleanMove == SAN_NULLMOVE) {
              var res = {
                color: this._turn,
                from: 0,
                to: 0,
                piece: "k",
                flags: BITS.NULL_MOVE
              };
              return res;
            }
            var pieceType = inferPieceType(cleanMove);
            var moves = this._moves({
              legal: true,
              piece: pieceType
            });
            for (var i = 0, len = moves.length; i < len; i++) {
              if (cleanMove === strippedSan(this._moveToSan(moves[i], moves))) {
                return moves[i];
              }
            }
            if (strict) {
              return null;
            }
            var piece = void 0;
            var matches = void 0;
            var from = void 0;
            var to = void 0;
            var promotion = void 0;
            var overlyDisambiguated = false;
            matches = cleanMove.match(/([pnbrqkPNBRQK])?([a-h][1-8])x?-?([a-h][1-8])([qrbnQRBN])?/);
            if (matches) {
              piece = matches[1];
              from = matches[2];
              to = matches[3];
              promotion = matches[4];
              if (from.length == 1) {
                overlyDisambiguated = true;
              }
            } else {
              matches = cleanMove.match(/([pnbrqkPNBRQK])?([a-h]?[1-8]?)x?-?([a-h][1-8])([qrbnQRBN])?/);
              if (matches) {
                piece = matches[1];
                from = matches[2];
                to = matches[3];
                promotion = matches[4];
                if (from.length == 1) {
                  overlyDisambiguated = true;
                }
              }
            }
            pieceType = inferPieceType(cleanMove);
            moves = this._moves({
              legal: true,
              piece: piece ? piece : pieceType
            });
            if (!to) {
              return null;
            }
            for (var _i8 = 0, _len5 = moves.length; _i8 < _len5; _i8++) {
              if (!from) {
                if (cleanMove === strippedSan(this._moveToSan(moves[_i8], moves)).replace("x", "")) {
                  return moves[_i8];
                }
              } else if ((!piece || piece.toLowerCase() == moves[_i8].piece) && Ox88[from] == moves[_i8].from && Ox88[to] == moves[_i8].to && (!promotion || promotion.toLowerCase() == moves[_i8].promotion)) {
                return moves[_i8];
              } else if (overlyDisambiguated) {
                var square = algebraic(moves[_i8].from);
                if ((!piece || piece.toLowerCase() == moves[_i8].piece) && Ox88[to] == moves[_i8].to && (from == square[0] || from == square[1]) && (!promotion || promotion.toLowerCase() == moves[_i8].promotion)) {
                  return moves[_i8];
                }
              }
            }
            return null;
          }
        }, {
          key: "ascii",
          value: function ascii() {
            var s = "   +------------------------+\n";
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              if (file(i) === 0) {
                s += " " + "87654321"[rank(i)] + " |";
              }
              if (this._board[i]) {
                var piece = this._board[i].type;
                var color = this._board[i].color;
                var symbol = color === WHITE ? piece.toUpperCase() : piece.toLowerCase();
                s += " " + symbol + " ";
              } else {
                s += " . ";
              }
              if (i + 1 & 136) {
                s += "|\n";
                i += 8;
              }
            }
            s += "   +------------------------+\n";
            s += "     a  b  c  d  e  f  g  h";
            return s;
          }
        }, {
          key: "perft",
          value: function perft(depth) {
            var moves = this._moves({
              legal: false
            });
            var nodes = 0;
            var color = this._turn;
            for (var i = 0, len = moves.length; i < len; i++) {
              this._makeMove(moves[i]);
              if (!this._isKingAttacked(color)) {
                if (depth - 1 > 0) {
                  nodes += this.perft(depth - 1);
                } else {
                  nodes++;
                }
              }
              this._undoMove();
            }
            return nodes;
          }
        }, {
          key: "setTurn",
          value: function setTurn(color) {
            if (this._turn == color) {
              return false;
            }
            this.move("--");
            return true;
          }
        }, {
          key: "turn",
          value: function turn() {
            return this._turn;
          }
        }, {
          key: "board",
          value: function board() {
            var output = [];
            var row = [];
            for (var i = Ox88.a8; i <= Ox88.h1; i++) {
              if (this._board[i] == null) {
                row.push(null);
              } else {
                row.push({
                  square: algebraic(i),
                  type: this._board[i].type,
                  color: this._board[i].color
                });
              }
              if (i + 1 & 136) {
                output.push(row);
                row = [];
                i += 8;
              }
            }
            return output;
          }
        }, {
          key: "squareColor",
          value: function squareColor(square) {
            if (square in Ox88) {
              var sq = Ox88[square];
              return (rank(sq) + file(sq)) % 2 === 0 ? "light" : "dark";
            }
            return null;
          }
        }, {
          key: "history",
          value: function history() {
            var _ref10 = arguments.length > 0 && arguments[0] !== undefined ? arguments[0] : {},
              _ref10$verbose = _ref10.verbose,
              verbose = _ref10$verbose === void 0 ? false : _ref10$verbose;
            var reversedHistory = [];
            var moveHistory = [];
            while (this._history.length > 0) {
              reversedHistory.push(this._undoMove());
            }
            while (true) {
              var move = reversedHistory.pop();
              if (!move) {
                break;
              }
              if (verbose) {
                moveHistory.push(new Move(this, move));
              } else {
                moveHistory.push(this._moveToSan(move, this._moves()));
              }
              this._makeMove(move);
            }
            return moveHistory;
          }
          /*
           * Keeps track of position occurrence counts for the purpose of repetition
           * checking. Old positions are removed from the map if their counts are reduced to 0.
           */
        }, {
          key: "_getPositionCount",
          value: function _getPositionCount(hash) {
            var _a;
            return (_a = this._positionCount.get(hash)) != null ? _a : 0;
          }
        }, {
          key: "_incPositionCount",
          value: function _incPositionCount() {
            var _a;
            this._positionCount.set(this._hash, ((_a = this._positionCount.get(this._hash)) != null ? _a : 0) + 1);
          }
        }, {
          key: "_decPositionCount",
          value: function _decPositionCount(hash) {
            var _a;
            var currentCount = (_a = this._positionCount.get(hash)) != null ? _a : 0;
            if (currentCount === 1) {
              this._positionCount.delete(hash);
            } else {
              this._positionCount.set(hash, currentCount - 1);
            }
          }
        }, {
          key: "_pruneComments",
          value: function _pruneComments() {
            var _this4 = this;
            var reversedHistory = [];
            var currentComments = {};
            var copyComment = function copyComment(fen) {
              if (fen in _this4._comments) {
                currentComments[fen] = _this4._comments[fen];
              }
            };
            while (this._history.length > 0) {
              reversedHistory.push(this._undoMove());
            }
            copyComment(this.fen());
            while (true) {
              var move = reversedHistory.pop();
              if (!move) {
                break;
              }
              this._makeMove(move);
              copyComment(this.fen());
            }
            this._comments = currentComments;
          }
        }, {
          key: "getComment",
          value: function getComment() {
            return this._comments[this.fen()];
          }
        }, {
          key: "setComment",
          value: function setComment(comment) {
            this._comments[this.fen()] = comment.replace("{", "[").replace("}", "]");
          }
          /**
           * @deprecated Renamed to `removeComment` for consistency
           */
        }, {
          key: "deleteComment",
          value: function deleteComment() {
            return this.removeComment();
          }
        }, {
          key: "removeComment",
          value: function removeComment() {
            var comment = this._comments[this.fen()];
            delete this._comments[this.fen()];
            return comment;
          }
        }, {
          key: "getComments",
          value: function getComments() {
            var _this5 = this;
            this._pruneComments();
            return Object.keys(this._comments).map(function (fen) {
              return {
                fen: fen,
                comment: _this5._comments[fen]
              };
            });
          }
          /**
           * @deprecated Renamed to `removeComments` for consistency
           */
        }, {
          key: "deleteComments",
          value: function deleteComments() {
            return this.removeComments();
          }
        }, {
          key: "removeComments",
          value: function removeComments() {
            var _this6 = this;
            this._pruneComments();
            return Object.keys(this._comments).map(function (fen) {
              var comment = _this6._comments[fen];
              delete _this6._comments[fen];
              return {
                fen: fen,
                comment: comment
              };
            });
          }
        }, {
          key: "setCastlingRights",
          value: function setCastlingRights(color, rights) {
            for (var _i9 = 0, _arr = [KING, QUEEN]; _i9 < _arr.length; _i9++) {
              var side = _arr[_i9];
              if (rights[side] !== void 0) {
                if (rights[side]) {
                  this._castling[color] |= SIDES[side];
                } else {
                  this._castling[color] &= ~SIDES[side];
                }
              }
            }
            this._updateCastlingRights();
            var result = this.getCastlingRights(color);
            return (rights[KING] === void 0 || rights[KING] === result[KING]) && (rights[QUEEN] === void 0 || rights[QUEEN] === result[QUEEN]);
          }
        }, {
          key: "getCastlingRights",
          value: function getCastlingRights(color) {
            return _defineProperty(_defineProperty({}, KING, (this._castling[color] & SIDES[KING]) !== 0), QUEEN, (this._castling[color] & SIDES[QUEEN]) !== 0);
          }
        }, {
          key: "moveNumber",
          value: function moveNumber() {
            return this._moveNumber;
          }
        }]);
      }();
      exports.BISHOP = BISHOP;
      exports.BLACK = BLACK;
      exports.Chess = Chess;
      exports.DEFAULT_POSITION = DEFAULT_POSITION;
      exports.KING = KING;
      exports.KNIGHT = KNIGHT;
      exports.Move = Move;
      exports.PAWN = PAWN;
      exports.QUEEN = QUEEN;
      exports.ROOK = ROOK;
      exports.SEVEN_TAG_ROSTER = SEVEN_TAG_ROSTER;
      exports.SQUARES = SQUARES;
      exports.WHITE = WHITE;
      exports.validateFen = validateFen;
      exports.xoroshiro128 = xoroshiro128;
    }
  });
  return require_chess();
}();
/*! Bundled license information:

chess.js/dist/cjs/chess.js:
  (**
   * @license
   * Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
   * All rights reserved.
   *
   * Redistribution and use in source and binary forms, with or without
   * modification, are permitted provided that the following conditions are met:
   *
   * 1. Redistributions of source code must retain the above copyright notice,
   *    this list of conditions and the following disclaimer.
   * 2. Redistributions in binary form must reproduce the above copyright notice,
   *    this list of conditions and the following disclaimer in the documentation
   *    and/or other materials provided with the distribution.
   *
   * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
   * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
   * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
   * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
   * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
   * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
   * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
   * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
   * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
   * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
   * POSSIBILITY OF SUCH DAMAGE.
   *)
*/

function beforeAuthenticateCustom(ctx, logger, nk, data) {
  function rejectAuthentication() {
    throw { message: 'Supabase authentication failed.', code: 16 };
  }

  var config = ctx && ctx.env;
  var authUrl = config && config.SUPABASE_AUTH_URL;
  var anonKey = config && config.SUPABASE_ANON_KEY;

  var account = data && data.account;
  var accessToken = account && account.id;

  if (
    typeof authUrl !== 'string' ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/auth\/v1\/user$/i.test(authUrl) ||
    typeof anonKey !== 'string' ||
    !anonKey.trim() ||
    typeof accessToken !== 'string' ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(accessToken)
  ) {
    rejectAuthentication();
  }

  var response = nk.httpRequest(
    authUrl,
    'GET',
    {
      Authorization: 'Bearer ' + accessToken,
      apikey: anonKey,
      Accept: 'application/json'
    },
    '',
    5000,
    false
  );

  if (!response || response.code !== 200) {
    logger.error(
      'Supabase verification failed: ' +
      (response ? response.code : 'no response')
    );
    rejectAuthentication();
  }

  var user;

  try {
    user = JSON.parse(response.body);
  } catch (error) {
    rejectAuthentication();
  }

  if (
    !user ||
    typeof user.id !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(user.id) ||
    typeof user.email_confirmed_at !== 'string' ||
    !user.email_confirmed_at
  ) {
    rejectAuthentication();
  }

  data.account.id = user.id;
  data.account.vars = {};
  data.create = true;
  data.username = '';

  logger.info('Supabase identity verified: ' + user.id);

  return data;
}


// ========================================
// CHESS MATCH INITIALIZATION
// ========================================

function chessMatchInit(ctx, logger, nk, params) {
  logger.info('Chess match initialized: ' + ctx.matchId);

  return {
    state: {
      players: {},
      reservations: {},
      status: 'waiting',
      maxPlayers: 2
    },
    tickRate: 1,
    label: 'game:chess'
  };
}


// ========================================
// PLAYER JOIN ATTEMPT
// ========================================

function chessMatchJoinAttempt(
  ctx,
  logger,
  nk,
  dispatcher,
  tick,
  state,
  presence,
  metadata
) {
  var userId = presence.userId;

  if (state.players[userId] || state.reservations[userId] !== undefined) {
    return {
      state: state,
      accept: false,
      rejectMessage: 'Player already joined.'
    };
  }

  // A seat belongs to its owner while they are away, so only count strangers once.
  var seats = {};
  [state.players, state.reservations, state.colors].forEach(function (group) {
    Object.keys(group).forEach(function (id) {
      seats[id] = true;
    });
  });

  if (!seats[userId] && Object.keys(seats).length >= state.maxPlayers) {
    return {
      state: state,
      accept: false,
      rejectMessage: 'Match is full.'
    };
  }

  state.reservations[userId] = tick;

  logger.info('Chess join accepted: ' + userId);

  return {
    state: state,
    accept: true
  };
}


// ========================================
// PLAYER JOIN
// ========================================

function chessMatchJoin(ctx, logger, nk, dispatcher, tick, state, presences) {
  presences.forEach(function (presence) {
    var userId = presence.userId;

    delete state.reservations[userId];
    state.players[userId] = presence;

    logger.info('Chess player joined: ' + userId);
  });

  if (Object.keys(state.players).length >= 2) {
    state.status = 'ready';
    logger.info('Chess match is ready: 2 players connected');
  }

  return {
    state: state
  };
}


// ========================================
// PLAYER LEAVE
// ========================================

function chessMatchLeave(ctx, logger, nk, dispatcher, tick, state, presences) {
  presences.forEach(function (presence) {
    var userId = presence.userId;

    delete state.players[userId];
    delete state.reservations[userId];

    logger.info('Chess player left: ' + userId);
  });

  if (Object.keys(state.players).length < 2) {
    state.status = 'waiting';
  }

  return {
    state: state
  };
}


// ========================================
// CHESS MATCH LOOP
// ========================================

function chessMatchLoop(ctx, logger, nk, dispatcher, tick, state, messages) {
  messages.forEach(function (message) {
    var sender = message.sender;

    if (!sender || !state.players[sender.userId]) {
      logger.warn('Rejected message from non-player');
      return;
    }

    if (state.status !== 'ready') {
      logger.warn('Message rejected: match is not ready');
      return;
    }

    if (message.opCode !== 1) {
      logger.warn('Unknown message opcode: ' + message.opCode);
      return;
    }

    // Convert incoming binary data into a UTF-8 string.
    var messageData;

    try {
      messageData = typeof message.data === 'string'
        ? message.data
        : nk.binaryToString(message.data);
    } catch (error) {
      logger.warn('Could not decode incoming message: ' + error);
      return;
    }

    if (
      typeof messageData !== 'string' ||
      messageData.length === 0 ||
      messageData.length > 4096
    ) {
      logger.warn('Invalid or oversized message');
      return;
    }

    var recipients = Object.keys(state.players)
      .filter(function (userId) {
        return userId !== sender.userId;
      })
      .map(function (userId) {
        return state.players[userId];
      });

    if (recipients.length > 0) {
      dispatcher.broadcastMessage(
        message.opCode,
        messageData,
        recipients,
        sender,
        true
      );

      logger.info(
        'Message relayed from ' +
        sender.userId +
        ': ' +
        messageData
      );
    }
  });

  return {
    state: state
  };
}


// ========================================
// MATCH SIGNAL
// ========================================

function chessMatchSignal(ctx, logger, nk, dispatcher, tick, state, data) {
  logger.info('Chess match signal received');

  return {
    state: state,
    data: data
  };
}


// ========================================
// MATCH TERMINATION
// ========================================

function chessMatchTerminate(
  ctx,
  logger,
  nk,
  dispatcher,
  tick,
  state,
  graceSeconds
) {
  logger.info('Chess match terminated: ' + ctx.matchId);

  return {
    state: state
  };
}


// ========================================
// CREATE CHESS MATCH RPC
// ========================================

function createChessMatch(ctx, logger, nk, payload) {
  var matchId = nk.matchCreate('chess_match', {});

  logger.info('Chess match created: ' + matchId);

  return JSON.stringify({
    matchId: matchId
  });
}


// ========================================
// SERVER AUTHORITATIVE CHESS
// ========================================

function chessMatchInit(ctx, logger, nk, params) {
  return {
    state: {
      players: {},
      reservations: {},
      colors: {},
      status: 'waiting',
      maxPlayers: 2,
      fen: new ChessEngine.Chess().fen(),
      ply: 0,
      emptyTicks: 0
    },
    tickRate: 1,
    label: 'game:chess'
  };
}

function chessMatchJoin(ctx, logger, nk, dispatcher, tick, state, presences) {
  presences.forEach(function(presence) {
    var id = presence.userId;
    delete state.reservations[id];

    if (!state.players[id]) {
      state.players[id] = presence;
      var count = Object.keys(state.players).length;
      state.colors[id] = count === 1 ? 'w' : 'b';
      logger.info('Chess player joined: ' + id);
    }
  });

  if (Object.keys(state.players).length === 2) {
    state.status = 'playing';
  }

  var recipients = Object.keys(state.players).map(function(id) {
    return state.players[id];
  });

  dispatcher.broadcastMessage(
    2,
    JSON.stringify({
      type: 'game_state',
      status: state.status,
      fen: state.fen,
      colors: state.colors,
      ply: state.ply
    }),
    recipients,
    null,
    true
  );

  return { state: state };
}

function chessMatchLoop(ctx, logger, nk, dispatcher, tick, state, messages) {
  // A join that was accepted but never completed must not hold the match open.
  Object.keys(state.reservations).forEach(function(id) {
    if (tick - state.reservations[id] >= RESERVATION_TICKS) {
      delete state.reservations[id];
    }
  });

  if (
    Object.keys(state.players).length === 0 &&
    Object.keys(state.reservations).length === 0
  ) {
    state.emptyTicks += 1;

    if (state.emptyTicks >= EMPTY_MATCH_TICKS) {
      logger.info('Ending empty chess match: ' + ctx.matchId);
      return null;
    }
  } else {
    state.emptyTicks = 0;
  }

  messages.forEach(function(message) {
    var sender = message.sender;

    if (!sender || !state.players[sender.userId]) return;

    if (message.opCode !== 1) return;

    if (state.status !== 'playing') {
      dispatcher.broadcastMessage(
        3,
        JSON.stringify({
          type: 'move_rejected',
          reason: state.status === 'waiting'
            ? 'Waiting for both players.'
            : 'Game is already over.'
        }),
        [sender],
        null,
        true
      );
      return;
    }

    var raw;

    try {
      raw = typeof message.data === 'string'
        ? message.data
        : nk.binaryToString(message.data);
    } catch (error) {
      return;
    }

    if (!raw || raw.length > 4096) return;

    var request;

    try {
      request = JSON.parse(raw);
    } catch (error) {
      return;
    }

    if (
      !request ||
      request.type !== 'move' ||
      typeof request.from !== 'string' ||
      typeof request.to !== 'string' ||
      !/^[a-h][1-8]$/.test(request.from) ||
      !/^[a-h][1-8]$/.test(request.to)
    ) {
      return;
    }

    var playerColor = state.colors[sender.userId];
    var game;

    try {
      game = new ChessEngine.Chess(state.fen);

      if (game.turn() !== playerColor) {
        throw new Error('Not your turn.');
      }

      var moveData = {
        from: request.from,
        to: request.to
      };

      if (request.promotion) {
        if (!/^[qrbn]$/.test(request.promotion)) {
          throw new Error('Invalid promotion.');
        }
        moveData.promotion = request.promotion;
      }

      var move = game.move(moveData);

      if (!move) throw new Error('Illegal move.');

      state.fen = game.fen();
      state.ply += 1;

      if (game.isCheckmate()) {
        state.status = 'checkmate';
      } else if (game.isDraw()) {
        state.status = 'draw';
      }

      var recipients = Object.keys(state.players).map(function(id) {
        return state.players[id];
      });

      dispatcher.broadcastMessage(
        2,
        JSON.stringify({
          type: 'move_accepted',
          move: {
            from: move.from,
            to: move.to,
            san: move.san,
            color: move.color,
            promotion: move.promotion || null
          },
          fen: state.fen,
          turn: game.turn(),
          ply: state.ply,
          status: state.status,
          check: game.isCheck()
        }),
        recipients,
        sender,
        true
      );

      logger.info('Accepted chess move: ' + move.san);

    } catch (error) {
      dispatcher.broadcastMessage(
        3,
        JSON.stringify({
          type: 'move_rejected',
          reason: String(error.message || error)
        }),
        [sender],
        null,
        true
      );

      logger.warn('Rejected chess move: ' + String(error));
    }
  });

  return { state: state };
}

// ========================================
// SIGN-IN AND WRITE RESTRICTIONS
// ========================================

// Supabase (custom authentication) is the only way to get or change an identity.
// Linking is refused too: a linked custom ID could claim another Supabase user.
function rejectOtherSignIn() {
  throw { message: 'Only Supabase authentication is allowed.', code: 7 };
}

// A refresh would extend a session without asking Supabase again.
function rejectSessionRefresh() {
  throw { message: 'Sign in again with Supabase.', code: 7 };
}

// Progress and ratings are written by server code only.
function rejectClientWrite() {
  throw { message: 'Client writes are not allowed.', code: 7 };
}

// ========================================
// MODULE INITIALIZATION
// ========================================

function InitModule(ctx, logger, nk, initializer) {
  initializer.registerBeforeAuthenticateCustom(beforeAuthenticateCustom);
  initializer.registerBeforeAuthenticateApple(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateDevice(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateEmail(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateFacebook(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateFacebookInstantGame(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateGameCenter(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateGoogle(rejectOtherSignIn);
  initializer.registerBeforeAuthenticateSteam(rejectOtherSignIn);
  initializer.registerBeforeLinkApple(rejectOtherSignIn);
  initializer.registerBeforeLinkCustom(rejectOtherSignIn);
  initializer.registerBeforeLinkDevice(rejectOtherSignIn);
  initializer.registerBeforeLinkEmail(rejectOtherSignIn);
  initializer.registerBeforeLinkFacebook(rejectOtherSignIn);
  initializer.registerBeforeLinkFacebookInstantGame(rejectOtherSignIn);
  initializer.registerBeforeLinkGameCenter(rejectOtherSignIn);
  initializer.registerBeforeLinkGoogle(rejectOtherSignIn);
  initializer.registerBeforeLinkSteam(rejectOtherSignIn);
  initializer.registerBeforeUnlinkApple(rejectOtherSignIn);
  initializer.registerBeforeUnlinkCustom(rejectOtherSignIn);
  initializer.registerBeforeUnlinkDevice(rejectOtherSignIn);
  initializer.registerBeforeUnlinkEmail(rejectOtherSignIn);
  initializer.registerBeforeUnlinkFacebook(rejectOtherSignIn);
  initializer.registerBeforeUnlinkFacebookInstantGame(rejectOtherSignIn);
  initializer.registerBeforeUnlinkGameCenter(rejectOtherSignIn);
  initializer.registerBeforeUnlinkGoogle(rejectOtherSignIn);
  initializer.registerBeforeUnlinkSteam(rejectOtherSignIn);
  initializer.registerBeforeSessionRefresh(rejectSessionRefresh);
  initializer.registerBeforeWriteStorageObjects(rejectClientWrite);
  initializer.registerBeforeDeleteStorageObjects(rejectClientWrite);
  initializer.registerBeforeWriteLeaderboardRecord(rejectClientWrite);
  initializer.registerBeforeWriteTournamentRecord(rejectClientWrite);

  initializer.registerRpc('create_chess_match', createChessMatch);

  initializer.registerMatch('chess_match', {
    matchInit: chessMatchInit,
    matchJoinAttempt: chessMatchJoinAttempt,
    matchJoin: chessMatchJoin,
    matchLeave: chessMatchLeave,
    matchLoop: chessMatchLoop,
    matchSignal: chessMatchSignal,
    matchTerminate: chessMatchTerminate
  });

  logger.info('Chess Arena authoritative chess module loaded');
}

// ========================================
// MATCH RECONNECT AND COLOR FIX
// ========================================

// The match runs one tick per second.
var EMPTY_MATCH_TICKS = 60;
var RESERVATION_TICKS = 10;

// Checkmate and draw are final; otherwise play needs both players connected.
function chessMatchStatus(state) {
  if (state.status === 'checkmate' || state.status === 'draw') return state.status;
  return Object.keys(state.players).length === 2 ? 'playing' : 'waiting';
}

chessMatchJoin = function(ctx, logger, nk, dispatcher, tick, state, presences) {
  presences.forEach(function(presence) {
    var id = presence.userId;
    delete state.reservations[id];

    if (!state.players[id]) {
      state.players[id] = presence;

      // A returning player keeps the colour held for them.
      if (!state.colors[id]) {
        var usedColors = {};
        Object.keys(state.colors).forEach(function(playerId) {
          usedColors[state.colors[playerId]] = true;
        });
        state.colors[id] = usedColors.w ? 'b' : 'w';
      }

      logger.info('Chess player joined: ' + id + ', color: ' + state.colors[id]);
    }
  });

  state.status = chessMatchStatus(state);

  var recipients = Object.keys(state.players).map(function(id) {
    return state.players[id];
  });

  dispatcher.broadcastMessage(
    2,
    JSON.stringify({
      type: 'game_state',
      status: state.status,
      fen: state.fen,
      colors: state.colors,
      ply: state.ply
    }),
    recipients,
    null,
    true
  );

  return { state: state };
};


chessMatchLeave = function(ctx, logger, nk, dispatcher, tick, state, presences) {
  presences.forEach(function(presence) {
    var id = presence.userId;

    delete state.players[id];
    delete state.reservations[id];

    // Before the first move the seat is free again. After it, the seat, colour
    // and board wait for the same player to come back.
    if (state.ply === 0) {
      delete state.colors[id];
    }

    logger.info('Chess player left: ' + id);
  });

  state.status = chessMatchStatus(state);

  var recipients = Object.keys(state.players).map(function(id) {
    return state.players[id];
  });

  if (recipients.length > 0) {
    dispatcher.broadcastMessage(
      2,
      JSON.stringify({
        type: 'game_state',
        status: state.status,
        fen: state.fen,
        colors: state.colors,
        ply: state.ply
      }),
      recipients,
      null,
      true
    );
  }

  return { state: state };
};
