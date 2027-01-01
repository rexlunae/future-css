use fc_diff::{diff_lines, diff_stats, split_lines, DiffKind};
use veritest::property;

#[property(cases = 256, seed = 0x4643_0001)]
fn diff_reconstructs_both_sides(a_lines: Vec<String>, b_lines: Vec<String>) {
    let before = a_lines.join("\n");
    let after = b_lines.join("\n");
    let expected_before = split_lines(&before);
    let expected_after = split_lines(&after);

    let lines = diff_lines(&before, &after);

    let mut rebuilt_before: Vec<&str> = Vec::new();
    let mut rebuilt_after: Vec<&str> = Vec::new();
    let mut next_old: u32 = 1;
    let mut next_new: u32 = 1;

    for line in &lines {
        match line.kind {
            DiffKind::Equal => {
                assert_eq!(line.old_line, Some(next_old));
                assert_eq!(line.new_line, Some(next_new));
                next_old += 1;
                next_new += 1;
                rebuilt_before.push(line.text.as_str());
                rebuilt_after.push(line.text.as_str());
            }
            DiffKind::Remove => {
                assert_eq!(line.old_line, Some(next_old));
                assert_eq!(line.new_line, None);
                next_old += 1;
                rebuilt_before.push(line.text.as_str());
            }
            DiffKind::Add => {
                assert_eq!(line.old_line, None);
                assert_eq!(line.new_line, Some(next_new));
                next_new += 1;
                rebuilt_after.push(line.text.as_str());
            }
        }
    }

    assert_eq!(rebuilt_before, expected_before);
    assert_eq!(rebuilt_after, expected_after);
}

#[property(cases = 256, seed = 0x4643_0002)]
fn diff_stats_and_identity(before: String, after: String) {
    let lines = diff_lines(&before, &after);
    let stats = diff_stats(&lines);
    let added = lines.iter().filter(|l| l.kind == DiffKind::Add).count() as u32;
    let removed = lines.iter().filter(|l| l.kind == DiffKind::Remove).count() as u32;

    assert_eq!(stats.added, added);
    assert_eq!(stats.removed, removed);
    assert_eq!(stats.identical, added == 0 && removed == 0);

    let self_stats = diff_stats(&diff_lines(&before, &before));
    assert!(self_stats.identical);
    assert_eq!(self_stats.added, 0);
    assert_eq!(self_stats.removed, 0);
}

#[property(cases = 256, seed = 0x4643_0003)]
fn split_lines_strips_all_line_terminators(text: String) {
    assert!(split_lines("").is_empty());
    let lines = split_lines(&text);
    for line in lines {
        assert!(!line.contains('\n'));
        assert!(!line.contains('\r'));
    }
}
