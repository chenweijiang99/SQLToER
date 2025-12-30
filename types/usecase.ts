// 用例图相关类型定义

export interface ManualRelationship {
  id: string;
  sourceId: string; // 源节点ID（参与者或用例）
  targetId: string; // 目标节点ID（参与者或用例）
  relationshipType: 'association' | 'include' | 'extend' | 'generalization';
}

export interface Actor {
  id: string;
  name: string;
  useCases: UseCase[];
  hasBoundary: boolean;
  boundaryName: string;
}

// 全局手动关系（存储在 App.tsx 中）
export interface UseCaseData {
  actors: Actor[];
  manualRelationships: ManualRelationship[];
}

export interface UseCase {
  id: string;
  name: string;
  relationshipType: 'association' | 'include' | 'extend' | 'generalization';
  inBoundary: boolean;
  // 用例可以有自己的边界和子用例
  hasBoundary?: boolean;
  boundaryName?: string;
  children?: UseCase[];
}

export const UseCaseNodeType = {
  ACTOR: 'actor',
  USECASE: 'usecase',
  BOUNDARY: 'boundary',
} as const;

export type UseCaseNodeTypeValue = typeof UseCaseNodeType[keyof typeof UseCaseNodeType];
