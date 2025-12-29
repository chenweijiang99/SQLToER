import React from 'react';
import { Trash2, Wand2, Eye, EyeOff, Share2 } from 'lucide-react';

interface ToolbarProps {
  onAutoLayout: () => void;
  onClear: () => void;
  showAttributes: boolean;
  setShowAttributes: (v: boolean) => void;
  showRelationships: boolean;
  setShowRelationships: (v: boolean) => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  onAutoLayout,
  onClear,
  showAttributes,
  setShowAttributes,
  showRelationships,
  setShowRelationships
}) => {
  return (
    <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 pointer-events-none">
      <div className="flex gap-2 bg-white p-2 rounded-lg shadow-xl border border-gray-100 pointer-events-auto">
        <button
          onClick={onAutoLayout}
          className="flex items-center gap-2 px-3 py-2 bg-indigo-50 text-indigo-700 rounded-md hover:bg-indigo-100 transition-colors text-sm font-medium"
          title="根据关系优化布局"
        >
          <Wand2 size={16} />
          优化布局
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
    </div>
  );
};