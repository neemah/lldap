//! Keeps the answers to a size that clients accept: they cut longer ones in the middle of the JSON.

use super::directory::{ToolError, ToolResult};
use schemars::JsonSchema;
use serde::Deserialize;
use serde_json::{Map, Value, json};

pub const MAX_RESPONSE_SIZE: usize = 100_000;
/// Room for the counters around the rows.
const ENVELOPE_SIZE: usize = 500;
/// For the tools that have this argument.
pub const WITHOUT_ATTRIBUTES: &str =
    "The attributes are too large for an answer. Set include_attributes to false.";
const DEFAULT_LIMIT: u32 = 50;
const MAX_LIMIT: u32 = 500;

#[derive(Clone, Copy)]
pub struct Page {
    offset: usize,
    limit: usize,
}

impl Page {
    pub fn new(offset: u32, limit: u32) -> ToolResult<Self> {
        if !(1..=MAX_LIMIT).contains(&limit) {
            return Err(ToolError::Invalid(format!(
                "limit must be between 1 and {MAX_LIMIT}."
            )));
        }
        Ok(Self {
            offset: offset as usize,
            limit: limit as usize,
        })
    }
}

pub fn default_limit() -> u32 {
    DEFAULT_LIMIT
}

#[derive(Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct NoArguments {}

/// `header` comes before the rows. A row that doesn't fit in an answer even alone is replaced by
/// `stub`, otherwise the caller would never get past it.
pub fn paginate<T>(
    header: Map<String, Value>,
    key: &str,
    items: &[T],
    page: Page,
    render: impl Fn(&T) -> Value,
    stub: impl Fn(&T) -> Value,
) -> ToolResult<Value> {
    let header_size = Value::Object(header.clone()).to_string().len() + ENVELOPE_SIZE;
    let budget = check_size(header_size)?;
    let mut rows = Vec::new();
    let mut size = 0;
    let mut truncated = false;
    for item in items.iter().skip(page.offset).take(page.limit) {
        let mut row = render(item);
        let mut row_size = row.to_string().len() + 1;
        if rows.is_empty() && row_size > budget {
            row = stub(item);
            row_size = row.to_string().len() + 1;
        }
        if size + row_size > budget && !rows.is_empty() {
            truncated = true;
            break;
        }
        size += row_size;
        rows.push(row);
    }
    let next = page.offset.saturating_add(rows.len());
    let mut result = header;
    result.insert("total".into(), json!(items.len()));
    result.insert("offset".into(), json!(page.offset));
    result.insert("limit".into(), json!(page.limit));
    result.insert("truncated".into(), json!(truncated));
    result.insert(
        "next_offset".into(),
        if next < items.len() {
            json!(next)
        } else {
            Value::Null
        },
    );
    result.insert(key.into(), Value::Array(rows));
    Ok(Value::Object(result))
}

/// Returns what is left for the rows. At least half of the answer, so that pages aren't tiny.
fn check_size(header_size: usize) -> ToolResult<usize> {
    if header_size > MAX_RESPONSE_SIZE / 2 {
        return Err(ToolError::Invalid(WITHOUT_ATTRIBUTES.to_owned()));
    }
    Ok(MAX_RESPONSE_SIZE - header_size)
}

/// For an answer that cannot be split. `too_large` tells the caller what to do if it doesn't fit.
pub fn single(value: Value, too_large: &str) -> ToolResult<Value> {
    if value.to_string().len() > MAX_RESPONSE_SIZE {
        return Err(ToolError::Invalid(too_large.to_owned()));
    }
    Ok(value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use pretty_assertions::assert_eq;

    fn get(items: &[usize], offset: u32, limit: u32) -> Value {
        paginate(
            Map::new(),
            "rows",
            items,
            Page::new(offset, limit).unwrap(),
            |size| json!("x".repeat(*size)),
            |size| json!({ "omitted": size }),
        )
        .unwrap()
    }

    #[test]
    fn whole_rows_within_the_size() {
        let items = [30_000; 10];
        let mut offset = 0;
        let mut seen = 0;
        loop {
            let page = get(&items, offset, 500);
            assert!(page.to_string().len() <= MAX_RESPONSE_SIZE);
            let rows = page["rows"].as_array().unwrap();
            assert!(rows.iter().all(|r| r.as_str().unwrap().len() == 30_000));
            seen += rows.len();
            assert_eq!(page["total"], 10);
            match page["next_offset"].as_u64() {
                Some(next) => {
                    assert_eq!(page["truncated"], true);
                    offset = next as u32;
                }
                None => break,
            }
        }
        assert_eq!(seen, 10);
    }

    #[test]
    fn a_huge_row_does_not_block_the_next_ones() {
        let items = [10, 200_000, 10];
        let first = get(&items, 0, 50);
        assert_eq!(first["next_offset"], 1);
        let second = get(&items, 1, 50);
        assert_eq!(second["rows"][0], json!({ "omitted": 200_000 }));
        assert_eq!(second["rows"].as_array().unwrap().len(), 2);
        assert_eq!(second["next_offset"], Value::Null);
    }

    #[test]
    fn limits() {
        let items = [1; 5];
        let page = get(&items, 0, 2);
        assert_eq!(page["truncated"], false);
        assert_eq!(page["next_offset"], 2);
        let page = get(&items, 100, 2);
        assert_eq!(page["rows"], json!([]));
        assert_eq!(page["total"], 5);
        assert_eq!(page["next_offset"], Value::Null);
        assert!(Page::new(0, 0).is_err());
        assert!(Page::new(0, 501).is_err());
    }
}
