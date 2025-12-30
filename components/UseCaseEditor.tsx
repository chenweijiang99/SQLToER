import React, { useState } from 'react';
import { Plus, Trash2, Square } from 'lucide-react';
import { Actor, UseCase, ManualRelationship } from '../types/usecase';

interface UseCaseEditorProps {
  actors: Actor[];
  onActorsChange: (actors: Actor[]) => void;
  manualRelationships: ManualRelationship[];
  onManualRelationshipsChange: (relationships: ManualRelationship[]) => void;
  onGenerate: () => void;
}

export const UseCaseEditor: React.FC<UseCaseEditorProps> = ({
  actors,
  onActorsChange,
  manualRelationships,
  onManualRelationshipsChange,
  onGenerate
}) => {

  // 获取所有可用的节点（参与者和用例）
  const getAllNodes = () => {
    const nodes: Array<{ id: string; name: string; type: 'actor' | 'usecase' }> = [];

    actors.forEach((actor) => {
      nodes.push({ id: actor.id, name: actor.name, type: 'actor' });

      const addUseCases = (useCases: UseCase[]) => {
        useCases.forEach((useCase) => {
          nodes.push({ id: useCase.id, name: useCase.name, type: 'usecase' });
          if (useCase.children && useCase.children.length > 0) {
            addUseCases(useCase.children);
          }
        });
      };

      addUseCases(actor.useCases);
    });

    return nodes;
  };

  // 添加参与者
  const addActor = () => {
    const newActor: Actor = {
      id: `actor-${Date.now()}`,
      name: `参与者${actors.length + 1}`,
      useCases: [],
      hasBoundary: false,
      boundaryName: '系统边界'
    };
    onActorsChange([...actors, newActor]);
  };

  // 删除参与者
  const removeActor = (actorId: string) => {
    onActorsChange(actors.filter(a => a.id !== actorId));
  };

  // 更新参与者名称
  const updateActorName = (actorId: string, name: string) => {
    onActorsChange(actors.map(a =>
      a.id === actorId ? { ...a, name } : a
    ));
  };

  // 更新边界设置
  const updateBoundary = (actorId: string, hasBoundary: boolean, boundaryName: string) => {
    onActorsChange(actors.map(a =>
      a.id === actorId ? { ...a, hasBoundary, boundaryName } : a
    ));
  };

  // 添加用例到参与者
  const addUseCaseToActor = (actorId: string) => {
    onActorsChange(actors.map(a => {
      if (a.id === actorId) {
        const newUseCase: UseCase = {
          id: `usecase-${Date.now()}`,
          name: `用例${a.useCases.length + 1}`,
          relationshipType: 'association',
          inBoundary: a.hasBoundary,
          hasBoundary: false,
          boundaryName: '子系统',
          children: []
        };
        return { ...a, useCases: [...a.useCases, newUseCase] };
      }
      return a;
    }));
  };

  // 递归查找并更新用例
  const updateUseCaseInTree = (
    useCases: UseCase[],
    useCaseId: string,
    updater: (uc: UseCase) => UseCase
  ): UseCase[] => {
    return useCases.map(uc => {
      if (uc.id === useCaseId) {
        return updater(uc);
      }
      if (uc.children && uc.children.length > 0) {
        return {
          ...uc,
          children: updateUseCaseInTree(uc.children, useCaseId, updater)
        };
      }
      return uc;
    });
  };

  // 递归查找并删除用例
  const removeUseCaseFromTree = (useCases: UseCase[], useCaseId: string): UseCase[] => {
    return useCases
      .filter(uc => uc.id !== useCaseId)
      .map(uc => ({
        ...uc,
        children: uc.children ? removeUseCaseFromTree(uc.children, useCaseId) : []
      }));
  };

  // 递归查找并添加子用例
  const addChildUseCaseToTree = (
    useCases: UseCase[],
    parentId: string,
    newUseCase: UseCase
  ): UseCase[] => {
    return useCases.map(uc => {
      if (uc.id === parentId) {
        return {
          ...uc,
          children: [...(uc.children || []), newUseCase]
        };
      }
      if (uc.children && uc.children.length > 0) {
        return {
          ...uc,
          children: addChildUseCaseToTree(uc.children, parentId, newUseCase)
        };
      }
      return uc;
    });
  };

  // 更新用例名称
  const updateUseCaseName = (actorId: string, useCaseId: string, name: string) => {
    onActorsChange(actors.map(a => {
      if (a.id === actorId) {
        return {
          ...a,
          useCases: updateUseCaseInTree(a.useCases, useCaseId, uc => ({ ...uc, name }))
        };
      }
      return a;
    }));
  };

  // 删除用例
  const removeUseCase = (actorId: string, useCaseId: string) => {
    onActorsChange(actors.map(a => {
      if (a.id === actorId) {
        return {
          ...a,
          useCases: removeUseCaseFromTree(a.useCases, useCaseId)
        };
      }
      return a;
    }));
  };

  // 切换用例边界
  const toggleUseCaseBoundary = (actorId: string, useCaseId: string) => {
    onActorsChange(actors.map(a => {
      if (a.id === actorId) {
        return {
          ...a,
          useCases: updateUseCaseInTree(a.useCases, useCaseId, uc => ({
            ...uc,
            hasBoundary: !uc.hasBoundary
          }))
        };
      }
      return a;
    }));
  };

  // 更新用例边界名称
  const updateUseCaseBoundaryName = (actorId: string, useCaseId: string, boundaryName: string) => {
    onActorsChange(actors.map(a => {
      if (a.id === actorId) {
        return {
          ...a,
          useCases: updateUseCaseInTree(a.useCases, useCaseId, uc => ({
            ...uc,
            boundaryName
          }))
        };
      }
      return a;
    }));
  };

  // 添加子用例
  const addChildUseCase = (actorId: string, parentUseCaseId: string) => {
    onActorsChange(actors.map(a => {
      if (a.id === actorId) {
        const newUseCase: UseCase = {
          id: `usecase-${Date.now()}`,
          name: `子用例${Date.now() % 100}`,
          relationshipType: 'association',
          inBoundary: false,
          hasBoundary: false,
          boundaryName: '子系统',
          children: []
        };
        return {
          ...a,
          useCases: addChildUseCaseToTree(a.useCases, parentUseCaseId, newUseCase)
        };
      }
      return a;
    }));
  };

  // 添加手动关系
  const addManualRelationship = () => {
    const newRelationship: ManualRelationship = {
      id: `manual-rel-${Date.now()}`,
      sourceId: '',
      targetId: '',
      relationshipType: 'association'
    };
    onManualRelationshipsChange([...manualRelationships, newRelationship]);
  };

  // 更新手动关系
  const updateManualRelationship = (
    id: string,
    field: 'sourceId' | 'targetId' | 'relationshipType',
    value: string
  ) => {
    onManualRelationshipsChange(
      manualRelationships.map(rel =>
        rel.id === id ? { ...rel, [field]: value } : rel
      )
    );
  };

  // 删除手动关系
  const removeManualRelationship = (id: string) => {
    onManualRelationshipsChange(manualRelationships.filter(rel => rel.id !== id));
  };

  // 递归渲染用例项
  const renderUseCaseItem = (actorId: string, useCase: UseCase, depth: number = 0) => {
    return (
      <div key={useCase.id} className={`space-y-2 ${depth > 0 ? 'ml-6 border-l-2 border-slate-200 pl-3' : ''}`}>
        <div className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg">
          <span className="text-sm">⚭</span>

          {/* 用例名称 */}
          <input
            type="text"
            value={useCase.name}
            onChange={(e) => updateUseCaseName(actorId, useCase.id, e.target.value)}
            className="w-32 px-2 py-1 border border-slate-200 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="用例名称"
          />

          {/* 关系类型选择 */}
          <select
            value={useCase.relationshipType}
            onChange={(e) => {
              onActorsChange(actors.map(a => {
                if (a.id === actorId) {
                  return {
                    ...a,
                    useCases: updateUseCaseInTree(a.useCases, useCase.id, uc => ({
                      ...uc,
                      relationshipType: e.target.value as any
                    }))
                  };
                }
                return a;
              }));
            }}
            className="px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="association">关联</option>
            <option value="include">包含</option>
            <option value="extend">扩展</option>
            <option value="generalization">泛化</option>
          </select>

          {/* 边界设置 */}
          <label className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={useCase.hasBoundary || false}
              onChange={(e) => toggleUseCaseBoundary(actorId, useCase.id)}
              className="w-4 h-4 text-blue-600"
            />
            <span className="text-xs text-slate-600">边界</span>
          </label>

          {useCase.hasBoundary && (
            <input
              type="text"
              value={useCase.boundaryName || ''}
              onChange={(e) => updateUseCaseBoundaryName(actorId, useCase.id, e.target.value)}
              className="w-24 px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="边界名称"
            />
          )}

          {/* 添加子用例按钮 */}
          <button
            onClick={() => addChildUseCase(actorId, useCase.id)}
            className="p-1 text-green-500 hover:bg-green-50 rounded transition-colors"
            title="添加子用例"
          >
            <Plus size={14} />
          </button>

          {/* 删除按钮 */}
          <button
            onClick={() => removeUseCase(actorId, useCase.id)}
            className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
            title="删除用例"
          >
            <Trash2 size={14} />
          </button>
        </div>

        {/* 递归渲染子用例 */}
        {useCase.children && useCase.children.length > 0 && (
          <div className="space-y-2">
            {useCase.children.map(child => renderUseCaseItem(actorId, child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* 顶部按钮 */}
      <div className="p-4 border-b border-slate-200 bg-white">
        <div className="flex gap-2">
          <button
            onClick={addActor}
            className="flex-1 py-2 px-3 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-sm font-medium shadow-sm transition-all flex items-center justify-center gap-1"
          >
            <Plus size={14} />
            添加参与者
          </button>
          <button
            onClick={onGenerate}
            className="flex-1 py-2 px-3 bg-green-500 hover:bg-green-600 text-white rounded-lg text-sm font-medium shadow-sm transition-all"
          >
            生成用例图
          </button>
        </div>
      </div>

      {/* 参与者列表 */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {actors.map((actor) => (
          <div key={actor.id} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            {/* 参与者头部 */}
            <div className="p-3 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className="text-lg">👤</span>
                <input
                  type="text"
                  value={actor.name}
                  onChange={(e) => updateActorName(actor.id, e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="参与者名称"
                />
                <button
                  onClick={() => removeActor(actor.id)}
                  className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                  title="删除参与者"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {/* 边界设置 */}
              <div className="mt-2 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={actor.hasBoundary}
                      onChange={(e) => updateBoundary(actor.id, e.target.checked, actor.boundaryName)}
                      className="w-4 h-4 text-blue-600"
                    />
                    <span className="text-xs text-slate-600">边界</span>
                  </label>

                  <input
                    type="text"
                    value={actor.boundaryName}
                    onChange={(e) => updateBoundary(actor.id, actor.hasBoundary, e.target.value)}
                    disabled={!actor.hasBoundary}
                    className={`flex-1 px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${!actor.hasBoundary ? 'bg-slate-100 text-slate-400' : ''}`}
                    placeholder="边界名称"
                  />
                  <button
                    onClick={() => addUseCaseToActor(actor.id)}
                    className="p-1 text-blue-500 hover:bg-blue-50 rounded transition-colors"
                    title="添加用例"
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            </div>

            {/* 用例列表 */}
            <div className="p-3 space-y-2">
              {actor.useCases.map((useCase) => renderUseCaseItem(actor.id, useCase))}
            </div>
          </div>
        ))}

        {actors.length === 0 && (
          <div className="text-center py-12 text-slate-400">
            <p className="text-sm">暂无参与者</p>
            <p className="text-xs mt-1">点击"添加参与者"开始创建用例图</p>
          </div>
        )}

        {/* 手动关系部分 */}
        {actors.length > 0 && (
          <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-700">关系连线</h3>
              <button
                onClick={addManualRelationship}
                className="py-1 px-3 bg-purple-500 hover:bg-purple-600 text-white rounded text-xs font-medium shadow-sm transition-all flex items-center gap-1"
              >
                <Plus size={12} />
                添加关系
              </button>
            </div>

            <div className="p-3 space-y-2">
              {manualRelationships.map((rel) => {
                const allNodes = getAllNodes();
                return (
                  <div key={rel.id} className="flex items-center gap-2 p-2 bg-slate-50 rounded-lg">
                    {/* 源节点选择 */}
                    <select
                      value={rel.sourceId}
                      onChange={(e) => updateManualRelationship(rel.id, 'sourceId', e.target.value)}
                      className="flex-1 px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <option value="">选择源节点</option>
                      {allNodes.map((node) => (
                        <option key={node.id} value={node.id}>
                          {node.type === 'actor' ? '👤' : '⚭'} {node.name}
                        </option>
                      ))}
                    </select>

                    {/* 关系类型选择 */}
                    <select
                      value={rel.relationshipType}
                      onChange={(e) => updateManualRelationship(rel.id, 'relationshipType', e.target.value)}
                      className="px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <option value="association">关联</option>
                      <option value="include">包含</option>
                      <option value="extend">扩展</option>
                      <option value="generalization">泛化</option>
                    </select>

                    {/* 目标节点选择 */}
                    <select
                      value={rel.targetId}
                      onChange={(e) => updateManualRelationship(rel.id, 'targetId', e.target.value)}
                      className="flex-1 px-2 py-1 border border-slate-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <option value="">选择目标节点</option>
                      {allNodes.map((node) => (
                        <option key={node.id} value={node.id}>
                          {node.type === 'actor' ? '👤' : '⚭'} {node.name}
                        </option>
                      ))}
                    </select>

                    {/* 删除按钮 */}
                    <button
                      onClick={() => removeManualRelationship(rel.id)}
                      className="p-1 text-red-500 hover:bg-red-50 rounded transition-colors"
                      title="删除关系"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}

              {manualRelationships.length === 0 && (
                <div className="text-center py-4 text-slate-400 text-xs">
                  暂无手动关系，点击"添加关系"创建
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
