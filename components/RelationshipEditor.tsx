import React, { useState, useCallback } from 'react';
import { Plus, Trash2, ArrowRight } from 'lucide-react';
import { ParsedTable } from '../types';

export interface Relationship {
  id: string;
  sourceEntity: string;
  targetEntity: string;
  relationshipName: string;
  sourceCardinality: '1' | 'n';
  targetCardinality: '1' | 'n';
}

interface RelationshipEditorProps {
  entities: ParsedTable[];
  relationships: Relationship[];
  onRelationshipsChange: (relationships: Relationship[]) => void;
}

const RelationshipEditor: React.FC<RelationshipEditorProps> = ({
  entities,
  relationships,
  onRelationshipsChange
}) => {
  // 添加新关系
  const handleAddRelationship = useCallback(() => {
    if (entities.length < 2) return;

    const newRelationship: Relationship = {
      id: `rel-${Date.now()}`,
      sourceEntity: entities[0]?.id || '',
      targetEntity: entities[1]?.id || entities[0]?.id || '',
      relationshipName: '关联',
      sourceCardinality: 'n',
      targetCardinality: '1'
    };
    onRelationshipsChange([...relationships, newRelationship]);
  }, [entities, relationships, onRelationshipsChange]);

  // 更新关系
  const handleUpdateRelationship = useCallback((index: number, updates: Partial<Relationship>) => {
    const newRelationships = [...relationships];
    newRelationships[index] = { ...newRelationships[index], ...updates };
    onRelationshipsChange(newRelationships);
  }, [relationships, onRelationshipsChange]);

  // 删除关系
  const handleDeleteRelationship = useCallback((index: number) => {
    const newRelationships = relationships.filter((_, i) => i !== index);
    onRelationshipsChange(newRelationships);
  }, [relationships, onRelationshipsChange]);

  // 获取实体名称
  const getEntityName = (entityId: string) => {
    const entity = entities.find(e => e.id === entityId);
    return entity?.label || '未知实体';
  };

  return (
    <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* 头部 */}
      <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">关联关系</h3>
          <p className="text-xs text-slate-500 mt-0.5">定义实体之间的关系</p>
        </div>
        <button
          onClick={handleAddRelationship}
          disabled={entities.length < 2}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          添加关系
        </button>
      </div>

      {/* 关系列表 */}
      <div className="flex-1 overflow-y-auto p-4">
        {entities.length < 2 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <p className="text-sm">需要至少两个实体</p>
            <p className="text-xs mt-1">请先添加实体后再定义关系</p>
          </div>
        ) : relationships.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <div className="w-16 h-16 mb-4 rounded-full bg-slate-100 flex items-center justify-center">
              <ArrowRight className="w-8 h-8" />
            </div>
            <p className="text-sm">暂无关系</p>
            <p className="text-xs mt-1">点击上方按钮添加关系</p>
          </div>
        ) : (
          <div className="space-y-3">
            {relationships.map((rel, index) => (
              <div
                key={rel.id}
                className="border border-slate-200 rounded-lg p-3 bg-white"
              >
                {/* 关系名称 */}
                <div className="flex items-center gap-2 mb-3">
                  <input
                    type="text"
                    value={rel.relationshipName}
                    onChange={(e) => handleUpdateRelationship(index, { relationshipName: e.target.value })}
                    className="flex-1 px-2 py-1 text-sm font-medium bg-slate-50 border border-slate-200 rounded focus:border-blue-500 focus:outline-none transition-colors"
                    placeholder="关系名称"
                  />
                  <button
                    onClick={() => handleDeleteRelationship(index)}
                    className="p-1 hover:bg-red-100 rounded transition-colors text-slate-400 hover:text-red-500"
                    title="删除关系"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* 源实体 -> 目标实体 */}
                <div className="flex items-center gap-2">
                  {/* 源实体 */}
                  <div className="flex-1">
                    <label className="block text-xs text-slate-500 mb-1">源实体</label>
                    <select
                      value={rel.sourceEntity}
                      onChange={(e) => handleUpdateRelationship(index, { sourceEntity: e.target.value })}
                      className="w-full px-2 py-1.5 text-sm bg-white border border-slate-200 rounded focus:border-blue-500 focus:outline-none transition-colors"
                    >
                      {entities.map(entity => (
                        <option key={entity.id} value={entity.id}>
                          {entity.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 源基数 */}
                  <div className="w-16">
                    <label className="block text-xs text-slate-500 mb-1">基数</label>
                    <select
                      value={rel.sourceCardinality}
                      onChange={(e) => handleUpdateRelationship(index, { sourceCardinality: e.target.value as '1' | 'n' })}
                      className="w-full px-2 py-1.5 text-sm bg-white border border-slate-200 rounded focus:border-blue-500 focus:outline-none transition-colors"
                    >
                      <option value="1">1</option>
                      <option value="n">n</option>
                    </select>
                  </div>

                  {/* 箭头 */}
                  <div className="flex items-end pb-1">
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </div>

                  {/* 目标基数 */}
                  <div className="w-16">
                    <label className="block text-xs text-slate-500 mb-1">基数</label>
                    <select
                      value={rel.targetCardinality}
                      onChange={(e) => handleUpdateRelationship(index, { targetCardinality: e.target.value as '1' | 'n' })}
                      className="w-full px-2 py-1.5 text-sm bg-white border border-slate-200 rounded focus:border-blue-500 focus:outline-none transition-colors"
                    >
                      <option value="1">1</option>
                      <option value="n">n</option>
                    </select>
                  </div>

                  {/* 目标实体 */}
                  <div className="flex-1">
                    <label className="block text-xs text-slate-500 mb-1">目标实体</label>
                    <select
                      value={rel.targetEntity}
                      onChange={(e) => handleUpdateRelationship(index, { targetEntity: e.target.value })}
                      className="w-full px-2 py-1.5 text-sm bg-white border border-slate-200 rounded focus:border-blue-500 focus:outline-none transition-colors"
                    >
                      {entities.map(entity => (
                        <option key={entity.id} value={entity.id}>
                          {entity.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 关系描述 */}
                <div className="mt-2 text-xs text-slate-500 text-center">
                  {getEntityName(rel.sourceEntity)} ({rel.sourceCardinality}) — {rel.relationshipName} — ({rel.targetCardinality}) {getEntityName(rel.targetEntity)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default RelationshipEditor;
