export enum NodeType {
  ENTITY = 'entity',
  ATTRIBUTE = 'attribute',
  RELATIONSHIP = 'relationship',
  CARDINALITY = 'cardinality'
}

export interface ParsedTable {
  id: string;
  name: string; // The raw table name
  label: string; // The display name (comment or name)
  columns: ParsedColumn[];
  foreignKeys: ParsedForeignKey[];
}

export interface ParsedColumn {
  id: string;
  name: string;
  label: string;
  isPrimaryKey: boolean;
  type: string;
}

export interface ParsedForeignKey {
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
}

export interface ERNodeData {
  label: string;
  isPrimaryKey?: boolean;
  relationshipLabel?: string; // 用于显示关系基数，如 "1:n", "n:1", "n:m"
  onLabelChange?: (newLabel: string) => void;
}
