import React from 'react';
import { Trash2, Wand2, Eye, EyeOff, Share2, Download, Undo2, Redo2 } from 'lucide-react';

interface ToolbarProps {
  onAutoLayout: () => void;
  onClear: () => void;
  onExport: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  showAttributes: boolean;
  setShowAttributes: (v: boolean) => void;
  showRelationships: boolean;
  setShowRelationships: (v: boolean) => void;
  diagramType?: 'er' | 'usecase';
}

export const Toolbar: React.FC<ToolbarProps> = ({
  onAutoLayout,
  onClear,
  onExport,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  showAttributes,
  setShowAttributes,
  showRelationships,
  setShowRelationships,
  diagramType = 'er'
}) => {
  return (
    <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 pointer-events-none">
      <div className="flex gap-2 bg-white p-2 rounded-lg shadow-xl border border-gray-100 pointer-events-auto">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className={`flex items-center gap-1 px-3 py-2 rounded-md transition-colors text-sm font-medium ${
            canUndo
              ? 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              : 'bg-slate-50 text-slate-300 cursor-not-allowed'
          }`}
          title="撤销 (Ctrl+Z)"
        >
          <Undo2 size={16} />
          撤销
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className={`flex items-center gap-1 px-3 py-2 rounded-md transition-colors text-sm font-medium ${
            canRedo
              ? 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              : 'bg-slate-50 text-slate-300 cursor-not-allowed'
          }`}
          title="重做 (Ctrl+Y)"
        >
          <Redo2 size={16} />
          重做
        </button>
        <div className="w-px bg-slate-200 mx-1"></div>
        <button
          onClick={onAutoLayout}
          className="flex items-center gap-2 px-3 py-2 bg-indigo-50 text-indigo-700 rounded-md hover:bg-indigo-100 transition-colors text-sm font-medium"
          title="根据关系优化布局"
        >
          <Wand2 size={16} />
          优化布局
        </button>
        <button
          onClick={onExport}
          className="flex items-center gap-2 px-3 py-2 bg-green-50 text-green-700 rounded-md hover:bg-green-100 transition-colors text-sm font-medium"
          title="导出图片"
        >
          <Download size={16} />
          导出图片
        </button>
        <button
          onClick={onClear}
          className="flex items-center gap-2 px-3 py-2 bg-red-50 text-red-700 rounded-md hover:bg-red-100 transition-colors text-sm font-medium"
          title="清空画布"
        >
          <Trash2 size={16} />
          清空
        </button>
      </div>

      {/* 只在ER图模式下显示属性和关系切换按钮 */}
      {diagramType === 'er' && (
        <div className="flex gap-2 bg-white p-2 rounded-lg shadow-xl border border-gray-100 self-end pointer-events-auto">
          <button
            onClick={() => setShowAttributes(!showAttributes)}
            className={`flex items-center gap-2 px-3 py-2 rounded-md transition-colors text-sm font-medium ${showAttributes ? 'bg-slate-100 text-slate-700' : 'bg-slate-50 text-slate-400'}`}
            title={showAttributes ? "隐藏属性" : "显示属性"}
          >
            {showAttributes ? <Eye size={16} /> : <EyeOff size={16} />}
            <span>属性</span>
          </button>
          <button
            onClick={() => setShowRelationships(!showRelationships)}
            className={`flex items-center gap-2 px-3 py-2 rounded-md transition-colors text-sm font-medium ${showRelationships ? 'bg-orange-100 text-orange-700' : 'bg-slate-50 text-slate-400'}`}
            title={showRelationships ? "隐藏关系" : "显示关系"}
          >
            <Share2 size={16} />
            <span>关系</span>
          </button>
        </div>
      )}
    </div>
  );
};