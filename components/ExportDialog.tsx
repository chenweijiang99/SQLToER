import React, { useState, useCallback } from 'react';
import { X, Download, FileImage, Package } from 'lucide-react';
import { toPng, toSvg } from 'html-to-image';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { Node, Edge } from 'reactflow';
import { ParsedTable, NodeType } from '../types';
import { UseCaseNodeType } from '../types/usecase';

// 生成 draw.io XML 格式
const generateDrawioXML = (
  nodes: Node[],
  edges: Edge[],
  showAttributes: boolean = true,
  showRelationships: boolean = true
): string => {
  // 过滤掉被隐藏的节点
  const visibleNodes = nodes.filter(node => {
    if (!showAttributes && node.type === NodeType.ATTRIBUTE) return false;
    if (!showRelationships && (node.type === NodeType.RELATIONSHIP || node.type === NodeType.CARDINALITY)) return false;
    return true;
  });

  // 获取可见节点的ID集合
  const visibleNodeIds = new Set(visibleNodes.map(n => n.id));

  // 过滤掉连接到被隐藏节点的边
  const visibleEdges = edges.filter(edge =>
    visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)
  );

  // draw.io 使用 mxGraph XML 格式
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<mxfile host="app.diagrams.net" modified="' + new Date().toISOString() + '" agent="ER Diagram Generator" version="22.0.0">\n';
  xml += '  <diagram name="ER Diagram" id="er-diagram">\n';
  xml += '    <mxGraphModel dx="1422" dy="794" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="827" pageHeight="1169" math="0" shadow="0">\n';
  xml += '      <root>\n';
  xml += '        <mxCell id="0" />\n';
  xml += '        <mxCell id="1" parent="0" />\n';

  let cellId = 2;

  // 递归计算节点的绝对位置
  const calculateAbsolutePosition = (node: Node, nodes: Node[]): { x: number; y: number } => {
    let x = node.position.x;
    let y = node.position.y;

    if (node.parentNode) {
      const parentNode = nodes.find(n => n.id === node.parentNode);
      if (parentNode) {
        const parentPos = calculateAbsolutePosition(parentNode, nodes);
        x += parentPos.x;
        y += parentPos.y;
      }
    }

    return { x, y };
  };

  // 创建节点
  visibleNodes.forEach(node => {
    // 递归计算绝对位置（处理多层嵌套）
    const absolutePos = calculateAbsolutePosition(node, visibleNodes);
    const x = absolutePos.x;
    const y = absolutePos.y;

    // 使用节点的实际宽度和高度，如果没有则使用默认值
    let width = node.width || 160;
    let height = node.height || 100;
    let style = '';
    let value = node.data.label || '';

    // ER图节点类型
    if (node.type === NodeType.ENTITY) {
      // 实体节点：矩形
      width = node.width || 160;
      height = node.height || 80;
      style = 'rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontStyle=1;fontSize=14;';
    } else if (node.type === NodeType.ATTRIBUTE) {
      // 属性节点：椭圆
      width = node.width || 120;
      height = node.height || 60;
      style = 'ellipse;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontSize=12;';
      if (node.data.isPrimaryKey) {
        style += 'fontStyle=1;textDecoration=underline;';
      }
    } else if (node.type === NodeType.RELATIONSHIP) {
      // 关系节点：菱形
      width = node.width || 120;
      height = node.height || 80;
      style = 'rhombus;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontSize=12;';
    } else if (node.type === NodeType.CARDINALITY) {
      // 基数标签：文本
      width = node.width || 30;
      height = node.height || 30;
      style = 'text;html=1;strokeColor=none;fillColor=none;align=center;verticalAlign=middle;whiteSpace=wrap;rounded=0;fontSize=12;';
    }
    // 用例图节点类型
    else if (node.type === UseCaseNodeType.ACTOR) {
      // 参与者：UML Actor图形（小人）
      width = node.width || 60;
      height = node.height || 120;
      style = 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;fillColor=#ffffff;strokeColor=#000000;fontSize=12;';
    } else if (node.type === UseCaseNodeType.USECASE) {
      // 用例：椭圆
      width = node.width || 140;
      height = node.height || 80;
      style = 'ellipse;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;fontSize=12;';
    } else if (node.type === UseCaseNodeType.BOUNDARY) {
      // 边界：矩形框，标题居中显示在顶部
      width = node.width || 400;
      height = node.height || 300;
      style = 'rounded=0;whiteSpace=wrap;html=1;fillColor=none;strokeColor=#000000;fontSize=14;fontStyle=1;dashed=1;dashPattern=8 8;align=center;verticalAlign=top;spacingTop=5;';
    }

    xml += `        <mxCell id="${cellId}" value="${escapeXml(value)}" style="${style}" vertex="1" parent="1">\n`;
    xml += `          <mxGeometry x="${x}" y="${y}" width="${width}" height="${height}" as="geometry" />\n`;
    xml += '        </mxCell>\n';

    // 存储节点ID映射
    (node as any)._drawioId = cellId;
    cellId++;
  });

  // 创建边
  visibleEdges.forEach(edge => {
    const sourceNode = visibleNodes.find(n => n.id === edge.source);
    const targetNode = visibleNodes.find(n => n.id === edge.target);

    if (sourceNode && targetNode) {
      const sourceId = (sourceNode as any)._drawioId;
      const targetId = (targetNode as any)._drawioId;

      // 根据关系类型设置边的样式
      let edgeStyle = 'html=1;rounded=0;strokeColor=#000000;';
      let edgeLabel = '';
      const relationshipType = edge.data?.relationshipType;

      if (relationshipType === 'include') {
        // 包含关系：虚线 + 实心箭头 + <<include>>标签
        edgeStyle = 'html=1;rounded=0;dashed=1;dashPattern=5 5;endArrow=classic;endFill=1;strokeColor=#000000;fontSize=11;';
        edgeLabel = '<<include>>';
      } else if (relationshipType === 'extend') {
        // 扩展关系：虚线 + 实心箭头 + <<extend>>标签
        edgeStyle = 'html=1;rounded=0;dashed=1;dashPattern=5 5;endArrow=classic;endFill=1;strokeColor=#000000;fontSize=11;';
        edgeLabel = '<<extend>>';
      } else if (relationshipType === 'generalization') {
        // 泛化关系：实线 + 空心三角箭头
        edgeStyle = 'html=1;rounded=0;endArrow=block;endFill=0;strokeColor=#000000;';
      } else if (relationshipType === 'association') {
        // 关联关系：实线 + 实心箭头
        edgeStyle = 'html=1;rounded=0;endArrow=classic;endFill=1;strokeColor=#000000;';
      } else {
        // 默认样式（ER图的边）
        edgeStyle = 'html=1;rounded=0;endArrow=none;strokeColor=#000000;';
      }

      xml += `        <mxCell id="${cellId}" value="${escapeEdgeLabel(edgeLabel)}" style="${edgeStyle}" edge="1" parent="1" source="${sourceId}" target="${targetId}">\n`;
      if (edgeLabel) {
        // 如果有标签，不需要偏移，让标签显示在线上
        xml += '          <mxGeometry relative="1" as="geometry" />\n';
      } else {
        xml += '          <mxGeometry relative="1" as="geometry" />\n';
      }
      xml += '        </mxCell>\n';
      cellId++;
    }
  });

  xml += '      </root>\n';
  xml += '    </mxGraphModel>\n';
  xml += '  </diagram>\n';
  xml += '</mxfile>';

  return xml;
};

// XML 转义函数
const escapeXml = (text: string): string => {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

// 用于边标签的双重转义函数（因为draw.io会在html=1模式下解析两次）
const escapeEdgeLabel = (text: string): string => {
  return text
    .replace(/&/g, '&amp;amp;')
    .replace(/</g, '&amp;lt;')
    .replace(/>/g, '&amp;gt;');
};

// Canvas绘制工具函数
const drawEntityNode = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  scale: number = 2
) => {
  const width = 140 * scale;
  const height = 40 * scale;
  const padding = 16 * scale;

  // 绘制矩形背景
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2 * scale;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);

  // 绘制文字
  ctx.fillStyle = '#000000';
  ctx.font = `bold ${14 * scale}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + width / 2, y + height / 2);
};

const drawAttributeNode = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  isPrimaryKey: boolean = false,
  scale: number = 2
) => {
  const width = 120 * scale;
  const height = 60 * scale;
  const centerX = x + width / 2;
  const centerY = y + height / 2;

  // 绘制椭圆背景
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2 * scale;

  ctx.beginPath();
  ctx.ellipse(centerX, centerY, width / 2, height / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 绘制文字
  ctx.fillStyle = '#000000';
  ctx.font = `${isPrimaryKey ? 'bold ' : ''}${12 * scale}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, centerX, centerY);

  // 如果是主键，绘制下划线
  if (isPrimaryKey) {
    const textWidth = ctx.measureText(label).width;
    ctx.beginPath();
    ctx.moveTo(centerX - textWidth / 2, centerY + 8 * scale);
    ctx.lineTo(centerX + textWidth / 2, centerY + 8 * scale);
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
  }
};

const drawLine = (
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  scale: number = 2
) => {
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5 * scale;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
};

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  reactFlowWrapper: React.RefObject<HTMLDivElement>;
  entities: ParsedTable[];
  nodes: Node[];
  edges: Edge[];
  getEntityNodes: (entityId: string) => { nodes: Node[]; edges: Edge[] };
  showAttributes: boolean;
  showRelationships: boolean;
  diagramType?: 'er' | 'usecase';
}

type ExportFormat = 'png' | 'svg' | 'drawio';
type ExportMode = 'full' | 'batch';
type BackgroundType = 'transparent' | 'white';

const ExportDialog: React.FC<ExportDialogProps> = ({
  isOpen,
  onClose,
  reactFlowWrapper,
  entities,
  nodes,
  edges,
  getEntityNodes,
  showAttributes,
  showRelationships,
  diagramType = 'er'
}) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [exportMode, setExportMode] = useState<ExportMode>('full');
  const [background, setBackground] = useState<BackgroundType>('white');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState('');

  // 当切换到用例图模式时，重置为整体导出
  React.useEffect(() => {
    if (diagramType === 'usecase' && exportMode === 'batch') {
      setExportMode('full');
    }
  }, [diagramType, exportMode]);

  // 当对话框关闭时，重置文件名
  React.useEffect(() => {
    if (!isOpen) {
      setFileName('');
    }
  }, [isOpen]);

  // 设置默认文件名
  React.useEffect(() => {
    if (isOpen && !fileName) {
      const defaultName = diagramType === 'usecase' ? '用例图' : 'ER图';
      const date = new Date().toISOString().slice(0, 10);
      setFileName(`${defaultName}_${date}`);
    }
  }, [isOpen, diagramType, fileName]);

  // 导出整体图片或 draw.io 文件
  const exportFullImage = useCallback(async () => {
    if (!reactFlowWrapper.current) return;

    setIsExporting(true);
    setProgress(0);

    try {
      // 如果是 draw.io 格式，直接生成 XML
      if (format === 'drawio') {
        setProgress(50);
        const xml = generateDrawioXML(nodes, edges, showAttributes, showRelationships);
        setProgress(100);

        // 下载文件
        const blob = new Blob([xml], { type: 'application/xml' });
        const link = document.createElement('a');
        link.download = `${fileName}.drawio`;
        link.href = URL.createObjectURL(blob);
        link.click();
        URL.revokeObjectURL(link.href);

        onClose();
        return;
      }

      // PNG/SVG 格式的导出逻辑
      const element = reactFlowWrapper.current.querySelector('.react-flow') as HTMLElement;
      if (!element) {
        alert('找不到图表元素');
        return;
      }

      const options = {
        backgroundColor: background === 'white' ? '#ffffff' : undefined,
        pixelRatio: 2,
        filter: (node: HTMLElement) => {
          // 过滤掉控制按钮
          const className = node.className;
          if (typeof className === 'string') {
            return !className.includes('react-flow__controls') &&
                   !className.includes('react-flow__minimap');
          }
          return true;
        }
      };

      setProgress(50);

      let dataUrl: string;
      if (format === 'png') {
        dataUrl = await toPng(element, options);
      } else {
        dataUrl = await toSvg(element, options);
      }

      setProgress(100);

      // 下载文件
      const link = document.createElement('a');
      link.download = `${fileName}.${format}`;
      link.href = dataUrl;
      link.click();

      onClose();
    } catch (error) {
      console.error('导出失败:', error);
      alert('导出失败，请重试');
    } finally {
      setIsExporting(false);
      setProgress(0);
    }
  }, [reactFlowWrapper, format, background, nodes, edges, onClose, showAttributes, showRelationships, fileName]);

  // 使用Canvas绘制单个实体ER图
  const renderEntityToCanvas = useCallback((
    entity: ParsedTable,
    bgColor: string | null
  ): string => {
    const scale = 2;
    const padding = 60 * scale;
    const entityWidth = 140 * scale;
    const entityHeight = 40 * scale;
    const attrWidth = 120 * scale;
    const attrHeight = 60 * scale;
    const verticalGap = 80 * scale;
    const horizontalGap = 30 * scale;

    // 计算布局
    const columns = entity.columns;
    const attrCount = columns.length;

    // 属性分布在实体两侧
    const leftAttrs = columns.slice(0, Math.ceil(attrCount / 2));
    const rightAttrs = columns.slice(Math.ceil(attrCount / 2));

    // 计算画布尺寸
    const maxSideAttrs = Math.max(leftAttrs.length, rightAttrs.length);
    const canvasWidth = padding * 2 + entityWidth + (attrWidth + horizontalGap) * 2;
    const canvasHeight = padding * 2 + Math.max(entityHeight, maxSideAttrs * (attrHeight + 20 * scale));

    // 创建Canvas
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d')!;

    // 绘制背景
    if (bgColor) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }

    // 实体位置（居中）
    const entityX = (canvasWidth - entityWidth) / 2;
    const entityY = (canvasHeight - entityHeight) / 2;

    // 绘制实体节点
    drawEntityNode(ctx, entityX, entityY, entity.label || entity.name, scale);

    // 绘制左侧属性
    const leftStartY = entityY + entityHeight / 2 - (leftAttrs.length * (attrHeight + 20 * scale)) / 2 + 10 * scale;
    leftAttrs.forEach((col, index) => {
      const attrX = padding;
      const attrY = leftStartY + index * (attrHeight + 20 * scale);

      // 绘制连接线
      const lineStartX = attrX + attrWidth;
      const lineStartY = attrY + attrHeight / 2;
      const lineEndX = entityX;
      const lineEndY = entityY + entityHeight / 2;
      drawLine(ctx, lineStartX, lineStartY, lineEndX, lineEndY, scale);

      // 绘制属性节点
      drawAttributeNode(ctx, attrX, attrY, col.label || col.name, col.isPrimaryKey, scale);
    });

    // 绘制右侧属性
    const rightStartY = entityY + entityHeight / 2 - (rightAttrs.length * (attrHeight + 20 * scale)) / 2 + 10 * scale;
    rightAttrs.forEach((col, index) => {
      const attrX = canvasWidth - padding - attrWidth;
      const attrY = rightStartY + index * (attrHeight + 20 * scale);

      // 绘制连接线
      const lineStartX = entityX + entityWidth;
      const lineStartY = entityY + entityHeight / 2;
      const lineEndX = attrX;
      const lineEndY = attrY + attrHeight / 2;
      drawLine(ctx, lineStartX, lineStartY, lineEndX, lineEndY, scale);

      // 绘制属性节点
      drawAttributeNode(ctx, attrX, attrY, col.label || col.name, col.isPrimaryKey, scale);
    });

    return canvas.toDataURL('image/png');
  }, []);

  // 使用Canvas绘制SVG
  const renderEntityToSvg = useCallback((
    entity: ParsedTable,
    bgColor: string | null
  ): string => {
    const scale = 1;
    const padding = 60;
    const entityWidth = 140;
    const entityHeight = 40;
    const attrWidth = 120;
    const attrHeight = 60;

    const columns = entity.columns;
    const attrCount = columns.length;

    const leftAttrs = columns.slice(0, Math.ceil(attrCount / 2));
    const rightAttrs = columns.slice(Math.ceil(attrCount / 2));

    const maxSideAttrs = Math.max(leftAttrs.length, rightAttrs.length);
    const canvasWidth = padding * 2 + entityWidth + (attrWidth + 30) * 2;
    const canvasHeight = padding * 2 + Math.max(entityHeight, maxSideAttrs * (attrHeight + 20));

    const entityX = (canvasWidth - entityWidth) / 2;
    const entityY = (canvasHeight - entityHeight) / 2;

    let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasWidth}" height="${canvasHeight}">`;

    // 背景
    if (bgColor) {
      svgContent += `<rect width="100%" height="100%" fill="${bgColor}"/>`;
    }

    // 实体矩形
    svgContent += `<rect x="${entityX}" y="${entityY}" width="${entityWidth}" height="${entityHeight}" fill="white" stroke="black" stroke-width="2"/>`;
    svgContent += `<text x="${entityX + entityWidth / 2}" y="${entityY + entityHeight / 2}" text-anchor="middle" dominant-baseline="middle" font-weight="bold" font-size="14" font-family="sans-serif">${entity.label || entity.name}</text>`;

    // 左侧属性
    const leftStartY = entityY + entityHeight / 2 - (leftAttrs.length * (attrHeight + 20)) / 2 + 10;
    leftAttrs.forEach((col, index) => {
      const attrX = padding;
      const attrY = leftStartY + index * (attrHeight + 20);
      const centerX = attrX + attrWidth / 2;
      const centerY = attrY + attrHeight / 2;

      // 连接线
      svgContent += `<line x1="${attrX + attrWidth}" y1="${centerY}" x2="${entityX}" y2="${entityY + entityHeight / 2}" stroke="black" stroke-width="1.5"/>`;

      // 椭圆
      svgContent += `<ellipse cx="${centerX}" cy="${centerY}" rx="${attrWidth / 2}" ry="${attrHeight / 2}" fill="white" stroke="black" stroke-width="2"/>`;

      // 文字
      const fontWeight = col.isPrimaryKey ? 'bold' : 'normal';
      const textDecoration = col.isPrimaryKey ? 'underline' : 'none';
      svgContent += `<text x="${centerX}" y="${centerY}" text-anchor="middle" dominant-baseline="middle" font-weight="${fontWeight}" font-size="12" font-family="sans-serif" text-decoration="${textDecoration}">${col.label || col.name}</text>`;
    });

    // 右侧属性
    const rightStartY = entityY + entityHeight / 2 - (rightAttrs.length * (attrHeight + 20)) / 2 + 10;
    rightAttrs.forEach((col, index) => {
      const attrX = canvasWidth - padding - attrWidth;
      const attrY = rightStartY + index * (attrHeight + 20);
      const centerX = attrX + attrWidth / 2;
      const centerY = attrY + attrHeight / 2;

      // 连接线
      svgContent += `<line x1="${entityX + entityWidth}" y1="${entityY + entityHeight / 2}" x2="${attrX}" y2="${centerY}" stroke="black" stroke-width="1.5"/>`;

      // 椭圆
      svgContent += `<ellipse cx="${centerX}" cy="${centerY}" rx="${attrWidth / 2}" ry="${attrHeight / 2}" fill="white" stroke="black" stroke-width="2"/>`;

      // 文字
      const fontWeight = col.isPrimaryKey ? 'bold' : 'normal';
      const textDecoration = col.isPrimaryKey ? 'underline' : 'none';
      svgContent += `<text x="${centerX}" y="${centerY}" text-anchor="middle" dominant-baseline="middle" font-weight="${fontWeight}" font-size="12" font-family="sans-serif" text-decoration="${textDecoration}">${col.label || col.name}</text>`;
    });

    svgContent += '</svg>';

    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgContent)));
  }, []);

  // 批量导出单个实体ER图
  const exportBatchImages = useCallback(async () => {
    if (entities.length === 0) return;

    setIsExporting(true);
    setProgress(0);

    try {
      const zip = new JSZip();
      const bgColor = background === 'white' ? '#ffffff' : null;

      for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        setProgress(Math.round((i / entities.length) * 90));

        try {
          if (format === 'drawio') {
            // 为每个实体生成单独的 draw.io 文件
            const { nodes: entityNodes, edges: entityEdges } = getEntityNodes(entity.id);
            const xml = generateDrawioXML(entityNodes, entityEdges, showAttributes, showRelationships);
            zip.file(`${entity.label || entity.name}.drawio`, xml);
          } else {
            // PNG/SVG 格式
            let dataUrl: string;
            if (format === 'png') {
              dataUrl = renderEntityToCanvas(entity, bgColor);
            } else {
              dataUrl = renderEntityToSvg(entity, bgColor);
            }

            // 将 base64 转换为 blob
            const base64Data = dataUrl.split(',')[1];
            zip.file(`${entity.label || entity.name}.${format}`, base64Data, { base64: true });
          }
        } catch (err) {
          console.error(`导出 ${entity.label} 失败:`, err);
        }
      }

      setProgress(95);

      // 生成并下载 ZIP 文件
      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `${fileName}_批量导出.zip`);

      setProgress(100);
      onClose();
    } catch (error) {
      console.error('批量导出失败:', error);
      alert('批量导出失败，请重试');
    } finally {
      setIsExporting(false);
      setProgress(0);
    }
  }, [entities, format, background, renderEntityToCanvas, renderEntityToSvg, getEntityNodes, onClose, showAttributes, showRelationships, fileName]);

  const handleExport = () => {
    if (exportMode === 'full') {
      exportFullImage();
    } else {
      exportBatchImages();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl shadow-2xl w-[420px] max-w-[90vw] overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <h2 className="text-lg font-semibold text-slate-800">导出图表</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {/* 内容 */}
        <div className="p-5 space-y-5">
          {/* 导出模式 - 只在ER图模式下显示 */}
          {diagramType === 'er' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">导出模式</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setExportMode('full')}
                  className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all ${
                    exportMode === 'full'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600'
                  }`}
                >
                  <FileImage className="w-5 h-5" />
                  <div className="text-left">
                    <div className="font-medium text-sm">整体导出</div>
                    <div className="text-xs opacity-70">导出完整ER图</div>
                  </div>
                </button>
                <button
                  onClick={() => setExportMode('batch')}
                  disabled={entities.length === 0}
                  className={`flex items-center gap-2 p-3 rounded-lg border-2 transition-all ${
                    exportMode === 'batch'
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-slate-200 hover:border-slate-300 text-slate-600'
                  } ${entities.length === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <Package className="w-5 h-5" />
                  <div className="text-left">
                    <div className="font-medium text-sm">批量导出</div>
                    <div className="text-xs opacity-70">每个实体单独导出</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* 文件名输入 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">文件名</label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="请输入文件名"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            />
          </div>

          {/* 格式选择 */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">导出格式</label>
            <div className="flex gap-3 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="format"
                  value="png"
                  checked={format === 'png'}
                  onChange={() => setFormat('png')}
                  className="w-4 h-4 text-blue-600"
                />
                <span className="text-sm text-slate-600">PNG</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="format"
                  value="svg"
                  checked={format === 'svg'}
                  onChange={() => setFormat('svg')}
                  className="w-4 h-4 text-blue-600"
                />
                <span className="text-sm text-slate-600">SVG</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="format"
                  value="drawio"
                  checked={format === 'drawio'}
                  onChange={() => setFormat('drawio')}
                  className="w-4 h-4 text-blue-600"
                />
                <span className="text-sm text-slate-600">Draw.io</span>
              </label>
            </div>
          </div>

          {/* 背景选择 - 只在 PNG/SVG 格式时显示 */}
          {format !== 'drawio' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">背景</label>
              <div className="flex gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="background"
                    value="white"
                    checked={background === 'white'}
                    onChange={() => setBackground('white')}
                    className="w-4 h-4 text-blue-600"
                  />
                  <span className="text-sm text-slate-600">白色背景</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="background"
                    value="transparent"
                    checked={background === 'transparent'}
                    onChange={() => setBackground('transparent')}
                    className="w-4 h-4 text-blue-600"
                  />
                  <span className="text-sm text-slate-600">透明背景</span>
                </label>
              </div>
            </div>
          )}

          {/* 进度条 */}
          {isExporting && (
            <div className="space-y-2">
              <div className="flex justify-between text-sm text-slate-600">
                <span>正在导出...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* 提示信息 - 只在ER图批量导出模式下显示 */}
          {diagramType === 'er' && exportMode === 'batch' && (
            <p className="text-xs text-slate-500">
              批量导出将为每个实体生成单独的图片，并打包为 ZIP 文件下载。
              共 {entities.length} 个实体。
            </p>
          )}
        </div>

        {/* 底部按钮 */}
        <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-200 bg-slate-50">
          <button
            onClick={onClose}
            disabled={isExporting}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
          >
            取消
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting || nodes.length === 0 || !fileName.trim()}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-4 h-4" />
            {isExporting ? '导出中...' : '导出'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExportDialog;
