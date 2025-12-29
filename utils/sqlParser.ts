import { ParsedTable, ParsedColumn, ParsedForeignKey } from '../types';

/**
 * Parses a raw SQL string into a structured format for ER generation.
 * Improved regex and splitting logic to handle various SQL dialects (MySQL/PostgreSQL).
 */
export const parseSQL = (sql: string): ParsedTable[] => {
  const tables: ParsedTable[] = [];
  
  // 1. Pre-process: Remove comments
  const cleanedSQL = sql
    .replace(/\/\*[\s\S]*?\*\//g, '') // remove multi-line comments
    .replace(/--.*$/gm, '') // remove single line comments
    .trim();

  // 2. Extract CREATE TABLE blocks
  // Matches: CREATE TABLE [IF NOT EXISTS] `name` ( ... ) [OPTIONS]
  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:`|"|\[)?(\w+)(?:`|"|\])?\s*\(([\s\S]*?)\)(?:\s*(?:ENGINE|DEFAULT\s+CHARSET|COMMENT)[^;]*)?;/gi;

  let match;
  while ((match = tableRegex.exec(cleanedSQL)) !== null) {
    const rawTableName = match[1];
    const columnBlock = match[2];
    const tailOptions = match[0].substring(match[0].lastIndexOf(')') + 1);

    // Extract table comment from tail options
    // Support formats: COMMENT='TxT', COMMENT 'TxT', COMMENT="TxT"
    let tableLabel = rawTableName;
    const tableCommentMatch = tailOptions.match(/COMMENT\s*=?\s*(?:'|")(.+?)(?:'|")/i);
    if (tableCommentMatch) {
      tableLabel = tableCommentMatch[1];
    }

    const tableId = rawTableName;
    const columns: ParsedColumn[] = [];
    const foreignKeys: ParsedForeignKey[] = [];

    // Split column block by comma, respecting parentheses and quotes
    const lines = splitColumns(columnBlock);

    lines.forEach(line => {
      line = line.trim();
      if (!line) return;

      const upperLine = line.toUpperCase();

      // Case A: PRIMARY KEY definition at table level
      if (upperLine.startsWith('PRIMARY KEY')) {
        const pkMatch = line.match(/\((.*?)\)/);
        if (pkMatch) {
          const pkCols = pkMatch[1].split(',').map(s => s.trim().replace(/[`"\[\]]/g, ''));
          pkCols.forEach(pkName => {
            const col = columns.find(c => c.name === pkName);
            if (col) col.isPrimaryKey = true;
          });
        }
        return;
      }

      // Case B: FOREIGN KEY definition at table level
      if (upperLine.startsWith('CONSTRAINT') || upperLine.startsWith('FOREIGN KEY')) {
        // Pattern: FOREIGN KEY (col) REFERENCES table(col)
        const fkMatch = line.match(/FOREIGN\s+KEY\s*\((.+?)\)\s*REFERENCES\s+(?:`|"|\[)?(\w+)(?:`|"|\])?\s*\((.+?)\)/i);
        if (fkMatch) {
          const sourceCol = fkMatch[1].replace(/[`"\[\]]/g, '').trim();
          const targetTable = fkMatch[2];
          const targetCol = fkMatch[3].replace(/[`"\[\]]/g, '').trim();
          foreignKeys.push({ sourceColumn: sourceCol, targetTable, targetColumn: targetCol });
        }
        return;
      }

      // Case C: Regular Column Definition
      // Pattern: `name` Type [Constraints] [COMMENT '...']
      const colMatch = line.match(/^(?:`|"|\[)?(\w+)(?:`|"|\])?\s+([a-zA-Z0-9_()]+)(.*)/);
      if (colMatch) {
        const colName = colMatch[1];
        const colType = colMatch[2];
        const rest = colMatch[3];

        let colLabel = colName;
        // Match comment: COMMENT '...' or COMMENT='...'
        const commentMatch = rest.match(/COMMENT\s*=?\s*(?:'|")(.+?)(?:'|")/i);
        if (commentMatch) {
          colLabel = commentMatch[1];
        }

        const isPrimaryKey = rest.toUpperCase().includes('PRIMARY KEY');

        columns.push({
          id: `${tableId}-${colName}`,
          name: colName,
          label: colLabel,
          isPrimaryKey,
          type: colType
        });
        
        // Handle inline REFERENCES (less common in MySQL complex dumps but possible)
        const inlineRefMatch = rest.match(/REFERENCES\s+(?:`|"|\[)?(\w+)(?:`|"|\])?\s*\((.+?)\)/i);
        if (inlineRefMatch) {
             foreignKeys.push({
                 sourceColumn: colName,
                 targetTable: inlineRefMatch[1],
                 targetColumn: inlineRefMatch[2].replace(/[`"\[\]]/g, '').trim()
             });
        }
      }
    });

    tables.push({
      id: tableId,
      name: rawTableName,
      label: tableLabel,
      columns,
      foreignKeys
    });
  }

  return tables;
};

// Helper to split SQL definitions by comma, ignoring commas inside parentheses AND quotes
function splitColumns(text: string): string[] {
  const result: string[] = [];
  let current = '';
  let parenDepth = 0;
  let inQuote = false;
  let quoteChar = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    
    // Handle quotes to ignore commas inside strings (e.g. COMMENT 'a,b')
    if ((char === "'" || char === '"') && parenDepth === 0) {
      if (!inQuote) {
        inQuote = true;
        quoteChar = char;
      } else if (char === quoteChar) {
        // specific check for escaped quotes could go here, but SQL usually escapes differently.
        // For simplicity, we assume standard closing quote.
        if (text[i-1] !== '\\') {
            inQuote = false;
        }
      }
    }

    if (!inQuote) {
      if (char === '(') parenDepth++;
      if (char === ')') parenDepth--;
    }
    
    if (char === ',' && parenDepth === 0 && !inQuote) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) result.push(current);
  return result;
}