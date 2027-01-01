use fc_model::TextBuffer;
use veritest::{model_check, property};

#[property(cases = 256, seed = 0x4643_0010)]
fn text_buffer_slice16_and_lines16_invariants(text: String, a: u8, b: u8) {
    let buf = TextBuffer::new(text.clone());
    let len16 = buf.len16();

    assert!(buf.char_count() <= len16);
    assert_eq!(len16, text.encode_utf16().count());
    assert_eq!(buf.slice16(0, len16).unwrap(), text);

    let modulus = len16 + 1;
    let i = usize::from(a) % modulus;
    let j = usize::from(b) % modulus;
    let (start, end) = if i <= j { (i, j) } else { (j, i) };
    let sliced = buf.slice16(start, end).unwrap();
    assert!(sliced.is_char_boundary(0));
    assert!(sliced.is_char_boundary(sliced.len()));

    let lines = buf.lines16();
    assert!(!lines.is_empty());
    assert_eq!(lines.first().unwrap().start, 0);
    assert_eq!(lines.last().unwrap().end, len16);
    for off in 0..=len16 {
        let line = buf.line_at(off).unwrap();
        assert!(line.start <= off && off <= line.end);
        assert!(line.end <= len16);
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
enum EditAction {
    InsertAsciiAtCaret,
    InsertEmojiAtCaret,
    InsertNewlineAtCaret,
    ReplaceMidSurrogate,
    DeleteFirstUnit,
}

#[model_check(max_states = 5_000, max_depth = 12, seed = 0x4643_0011)]
fn text_buffer_edit_state_machine() {
    init! {
        ("é😀".to_string(), 0usize)
    }

    actions! {
        EditAction::InsertAsciiAtCaret,
        EditAction::InsertEmojiAtCaret,
        EditAction::InsertNewlineAtCaret,
        EditAction::ReplaceMidSurrogate,
        EditAction::DeleteFirstUnit,
    }

    step! {
        |state: &(String, usize), action: &EditAction| {
            let mut buf = TextBuffer::new(state.0.clone());
            let len = buf.len16();
            let caret = state.1.min(len);
            let range = match action {
                EditAction::InsertAsciiAtCaret => {
                    if len + 1 > 4 {
                        return None;
                    }
                    buf.replace16(caret, caret, "x").ok()?
                }
                EditAction::InsertEmojiAtCaret => {
                    if len + 2 > 4 {
                        return None;
                    }
                    buf.replace16(caret, caret, "😀").ok()?
                }
                EditAction::InsertNewlineAtCaret => {
                    if len + 1 > 4 {
                        return None;
                    }
                    buf.replace16(caret, caret, "\n").ok()?
                }
                EditAction::ReplaceMidSurrogate => {
                    if len < 3 {
                        return None;
                    }
                    let start = caret.min(len - 1);
                    let end = (start + 1).min(len);
                    buf.replace16(start, end, "z").ok()?
                }
                EditAction::DeleteFirstUnit => {
                    if len == 0 {
                        return None;
                    }
                    buf.replace16(0, 1, "").ok()?
                }
            };
            if buf.len16() > 4 {
                return None;
            }
            Some((buf.as_str().to_string(), range.end))
        }
    }

    invariant! {
        |state: &(String, usize)| {
            let buf = TextBuffer::new(state.0.clone());
            let len = buf.len16();
            if len != buf.as_str().encode_utf16().count() {
                return false;
            }
            if state.1 > len {
                return false;
            }
            if buf.slice16(0, len).ok().as_deref() != Some(buf.as_str()) {
                return false;
            }
            let lines = buf.lines16();
            if lines.is_empty() || lines[0].start != 0 || lines[lines.len() - 1].end != len {
                return false;
            }
            (0..=len).all(|off| buf.line_at(off).is_ok())
        }
    }
}
