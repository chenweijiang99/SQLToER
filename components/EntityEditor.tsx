import React, { useState, useCallback } from 'react';
import { Plus, Trash2, ChevronDown, ChevronRight, GripVertical, Key } from 'lucide-react';
import { ParsedTable, ParsedColumn } from '../types';

interface EntityEditorProps {
  entities: ParsedTable[];
  onEntitiesChange: (entities: ParsedTable[]) => void;
}

interface EntityItemProps {
  entity: ParsedTable;
  onUpdate: (entity: ParsedTable) => void;
  onDelete: () => void;
}

// 单个实体编辑组件
const EntityItem: React.FC<EntityItemProps> = ({ entity, onUpdate, onDelete }) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [newAttributeName, setNewAttributeName] = useState('');

  // 更新实体名称
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onUpdate({ ...entity, label: e.target.value, name: e.target.value });
  };

  // 添加属性
  const handleAddAttribute = () => {
    if (!newAttributeName.trim()) return;

    const newColumn: ParsedColumn = {
      id: `col-${entity.id}-${Date.now()}`,
      name: newAttributeName.trim(),
      label: newAttributeName.trim(),
      isPrimaryKey: false,
      type: 'VARCHAR(255)'
    };

    onUpdate({
      ...entity,
      columns: [...entity.columns, newColumn]
    });
    setNewAttributeName('');
  };

  // 更新属性
  const handleUpdateAttribute = (index: number, updates: Partial<ParsedColumn>) => {
    const newColumns = [...entity.columns];
    newColumns[index] = { ...newColumns[index], ...updates };
    onUpdate({ ...entity, columns: newColumns });
  };

  // 删除属性
  const handleDeleteAttribute = (index: number) => {
    const newColumns = entity.columns.filter((_, i) => i !== index);
    onUpdate({ ...entity, columns: newColumns });
  };

  // 切换主键
  const handleTogglePrimaryKey = (index: number) => {
    const newColumns = [...entity.columns];
    newColumns[index] = { ...newColumns[index], isPrimaryKey: !newColumns[index].isPrimaryKey };
    onUpdate({ ...entity, columns: newColumns });
  };

  // 处理回车键添加属性
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleAddAttribute();
    }
  };

  return (
    <div className="border border-slate-200 rounded-lg mb-3 bg-white overflow-hidden">
      {/* 实体头部 */}
      <div className="flex items-center gap-2 p-3 bg-slate-50 border-b border-slate-200">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="p-1 hover:bg-slate-200 rounded transition-colors"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </button>
        <GripVertical className="w-4 h-4 text-slate-400 cursor-grab" />
        <input
          type="text"
          value={entity.label}
          onChange={handleNameChange}
          className="flex-1 px-2 py-1 text-sm font-medium bg-transparent border-b border-transparent hover:border-slate-300 focus:border-blue-500 focus:outline-none transition-colors"
          placeholder="输入实体名称"
        />
        <button
          onClick={onDelete}
          className="p-1 hover:bg-red-100 rounded transition-colors text-slate-400 hover:text-red-500"
          title="删除实体"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* 属性列表 */}
      {isExpanded && (
        <div className="p-3">
          {/* 现有属性 */}
          {entity.columns.length > 0 && (
            <div className="space-y-2 mb-3">
              {entity.columns.map((column, index) => (
                <div
                  key={column.id}
                  className="flex items-center gap-2 group"
                >
                  <button
                    onClick={() => handleTogglePrimaryKey(index)}
                    className={`p-1 rounded transition-colors ${
                      column.isPrimaryKey
                        ? 'bg-yellow-100 text-yellow-600'
                        : 'hover:bg-slate-100 text-slate-400'
                    }`}
                    title={column.isPrimaryKey ? '取消主键' : '设为主键'}
                  >
                    <Key className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="text"
                    value={column.label}
                    onChange={(e) => handleUpdateAttribute(index, { label: e.target.value, name: e.target.value })}
                    className="flex-1 px-2 py-1 text-sm bg-slate-50 border border-slate-200 rounded focus:border-blue-500 focus:outline-none transition-colors"
                    placeholder="属性名称"
                  />
                  <button
                    onClick={() => handleDeleteAttribute(index)}
                    className="p-1 opacity-0 group-hover:opacity-100 hover:bg-red-100 rounded transition-all text-slate-400 hover:text-red-500"
                    title="删除属性"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* 添加新属性 */}
          <div className="flex items-center gap-2">
            <div className="w-6" /> {/* 占位符，对齐主键按钮 */}
            <input
              type="text"
              value={newAttributeName}
              onChange={(e) => setNewAttributeName(e.target.value)}
              onKeyDown={handleKeyDown}
              className="flex-1 px-2 py-1 text-sm bg-white border border-dashed border-slate-300 rounded focus:border-blue-500 focus:outline-none transition-colors"
              placeholder="输入属性名称，回车添加"
            />
            <button
              onClick={handleAddAttribute}
              disabled={!newAttributeName.trim()}
              className="p-1 hover:bg-blue-100 rounded transition-colors text-slate-400 hover:text-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              title="添加属性"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// 实体编辑器主组件
const EntityEditor: React.FC<EntityEditorProps> = ({
  entities,
  onEntitiesChange
}) => {
  // 添加新实体
  const handleAddEntity = useCallback(() => {
    const newEntity: ParsedTable = {
      id: `table-${Date.now()}`,
      name: `新实体${entities.length + 1}`,
      label: `新实体${entities.length + 1}`,
      columns: [],
      foreignKeys: []
    };
    onEntitiesChange([...entities, newEntity]);
  }, [entities, onEntitiesChange]);

  // 更新实体
  const handleUpdateEntity = useCallback((index: number, entity: ParsedTable) => {
    const newEntities = [...entities];
    newEntities[index] = entity;
    onEntitiesChange(newEntities);
  }, [entities, onEntitiesChange]);

  // 删除实体
  const handleDeleteEntity = useCallback((index: number) => {
    const newEntities = entities.filter((_, i) => i !== index);
    onEntitiesChange(newEntities);
  }, [entities, onEntitiesChange]);

  return (
    <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* 头部 */}
      <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
        <div>
          <h3 className="text-sm font-semibold text-slate-700">实体和属性</h3>
          <p className="text-xs text-slate-500 mt-0.5">可视化编辑实体和属性</p>
        </div>
        <button
          onClick={handleAddEntity}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          添加实体
        </button>
      </div>

      {/* 实体列表 */}
      <div className="flex-1 overflow-y-auto p-4">
        {entities.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <div className="w-16 h-16 mb-4 rounded-full bg-slate-100 flex items-center justify-center">
              <Plus className="w-8 h-8" />
            </div>
            <p className="text-sm">暂无实体</p>
            <p className="text-xs mt-1">点击上方按钮添加实体</p>
          </div>
        ) : (
          entities.map((entity, index) => (
            <EntityItem
              key={entity.id}
              entity={entity}
              onUpdate={(updated) => handleUpdateEntity(index, updated)}
              onDelete={() => handleDeleteEntity(index)}
            />
          ))
        )}
      </div>
    </div>
  );
};

export default EntityEditor;
