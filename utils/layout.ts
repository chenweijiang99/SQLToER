import dagre from 'dagre';
import { Node, Edge } from 'reactflow';

export const getLayoutedElements = (nodes: Node[], edges: Edge[]) => {
  // 检测是否为用例图
  const hasUseCaseNodes = nodes.some(n => n.type === 'actor' || n.type === 'usecase');

  if (hasUseCaseNodes) {
    return getUseCaseLayoutedElements(nodes, edges);
  } else {
    return getERLayoutedElements(nodes, edges);
  }
};

// 用例图布局函数
const getUseCaseLayoutedElements = (nodes: Node[], edges: Edge[]) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  // 用例图的布局参数
  dagreGraph.setGraph({
    rankdir: 'LR',      // 从左到右
    nodesep: 100,       // 节点垂直间距
    ranksep: 250,       // 层级水平间距
    marginx: 60,
    marginy: 60
  });

  // 过滤出不同类型的节点
  const actorNodes = nodes.filter(n => n.type === 'actor');
  const useCaseNodes = nodes.filter(n => n.type === 'usecase');
  const boundaryNodes = nodes.filter(n => n.type === 'boundary');

  // 存储最终位置
  const finalPositions: Record<string, { x: number, y: number, width?: number, height?: number }> = {};

  // 计算边界的层级（嵌套深度）
  const calculateBoundaryLevel = (boundaryNode: Node): number => {
    const childBoundaries = nodes.filter(n => n.type === 'boundary' && n.parentNode === boundaryNode.id);
    if (childBoundaries.length === 0) {
      return 0;
    }
    let maxChildLevel = 0;
    childBoundaries.forEach(child => {
      const childLevel = calculateBoundaryLevel(child);
      maxChildLevel = Math.max(maxChildLevel, childLevel);
    });
    return maxChildLevel + 1;
  };

  // 计算所有边界的层级
  const boundaryLevels = new Map<string, number>();
  boundaryNodes.forEach((boundaryNode) => {
    const level = calculateBoundaryLevel(boundaryNode);
    boundaryLevels.set(boundaryNode.id, level);
  });

  // 第一步：按层级从深到浅处理边界内的子节点布局，计算边界大小
  const sortedBoundaries = [...boundaryNodes].sort((a, b) => {
    const levelA = boundaryLevels.get(a.id) || 0;
    const levelB = boundaryLevels.get(b.id) || 0;
    return levelB - levelA; // 从最深层开始处理
  });

  sortedBoundaries.forEach((boundaryNode) => {
    const childNodes = nodes.filter(n => n.parentNode === boundaryNode.id);

    if (childNodes.length === 0) {
      // 空边界使用最小尺寸
      finalPositions[boundaryNode.id] = {
        x: 0,
        y: 0,
        width: 400,
        height: 300
      };
      return;
    }

    // 分离用例和子边界
    const childUseCases = childNodes.filter(n => n.type === 'usecase');
    const childBoundaries = childNodes.filter(n => n.type === 'boundary');

    // 如果只有一个元素，简单放置
    if (childNodes.length === 1) {
      const child = childNodes[0];

      // 先确定子元素的尺寸
      let childWidth = 140;  // 默认用例宽度
      let childHeight = 80;  // 默认用例高度

      if (child.type === 'boundary') {
        const childSize = finalPositions[child.id];
        childWidth = childSize?.width || 400;
        childHeight = childSize?.height || 300;
      }

      // 计算边界大小（子元素 + padding）
      const padding = 40;
      const boundaryWidth = childWidth + padding * 2;
      const boundaryHeight = childHeight + padding * 2;

      // 子元素居中放置（相对于边界）
      const childX = padding;
      const childY = padding;

      if (child.type === 'usecase') {
        finalPositions[child.id] = {
          x: childX,
          y: childY
        };
      } else if (child.type === 'boundary') {
        const childSize = finalPositions[child.id];
        finalPositions[child.id] = {
          x: childX,
          y: childY,
          width: childSize?.width,
          height: childSize?.height
        };
      }

      // 更新边界大小
      finalPositions[boundaryNode.id] = {
        x: 0,
        y: 0,
        width: boundaryWidth,
        height: boundaryHeight
      };
      return;
    }

    // 创建局部布局图
    const localGraph = new dagre.graphlib.Graph();
    localGraph.setDefaultEdgeLabel(() => ({}));
    localGraph.setGraph({
      rankdir: 'LR',
      nodesep: 60,
      ranksep: 120,
      marginx: 40,
      marginy: 40
    });

    // 添加用例节点
    childUseCases.forEach(uc => {
      localGraph.setNode(uc.id, { width: 140, height: 80 });
    });

    // 添加子边界节点
    childBoundaries.forEach(b => {
      const size = finalPositions[b.id];
      localGraph.setNode(b.id, {
        width: size?.width || 400,
        height: size?.height || 300
      });
    });

    // 创建父子关系边：
    // 1. 用例 -> 子边界（通过parentNode关系）
    childUseCases.forEach(uc => {
      const childBoundariesOfUC = childBoundaries.filter(b => b.parentNode === uc.id);
      childBoundariesOfUC.forEach(b => {
        localGraph.setEdge(uc.id, b.id);
      });
    });

    // 2. 用例之间的边（通过edges数组）
    const childNodeIds = new Set(childNodes.map(n => n.id));
    edges.forEach(edge => {
      // 只处理边界内部的边
      if (childNodeIds.has(edge.source) && childNodeIds.has(edge.target)) {
        const sourceNode = childNodes.find(n => n.id === edge.source);
        const targetNode = childNodes.find(n => n.id === edge.target);

        // 用例之间的边，用于层级布局
        if (sourceNode?.type === 'usecase' && targetNode?.type === 'usecase') {
          // 根据关系类型决定方向
          const relType = edge.data?.relationshipType;
          if (relType === 'include' || relType === 'extend') {
            // include/extend: source -> target
            localGraph.setEdge(edge.source, edge.target);
          } else if (relType === 'generalization') {
            // generalization: child -> parent (反向)
            localGraph.setEdge(edge.target, edge.source);
          }
        }
      }
    });

    // 布局局部图
    dagre.layout(localGraph);

    // 应用局部位置（相对于边界）
    childUseCases.forEach(uc => {
      const nodeWithPosition = localGraph.node(uc.id);
      if (nodeWithPosition) {
        finalPositions[uc.id] = {
          x: nodeWithPosition.x - 70,
          y: nodeWithPosition.y - 40
        };
      }
    });

    childBoundaries.forEach(b => {
      const nodeWithPosition = localGraph.node(b.id);
      if (nodeWithPosition) {
        const size = finalPositions[b.id];
        finalPositions[b.id] = {
          x: nodeWithPosition.x - (size?.width || 200) / 2,
          y: nodeWithPosition.y - (size?.height || 150) / 2,
          width: size?.width,
          height: size?.height
        };
      }
    });

    // 计算边界的实际大小（基于布局后的子节点）
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    childNodes.forEach(child => {
      const childPos = finalPositions[child.id];
      if (!childPos) return;

      let childWidth = 140;  // 默认用例宽度
      let childHeight = 80;  // 默认用例高度

      if (child.type === 'boundary' && childPos.width && childPos.height) {
        childWidth = childPos.width;
        childHeight = childPos.height;
      }

      minX = Math.min(minX, childPos.x);
      minY = Math.min(minY, childPos.y);
      maxX = Math.max(maxX, childPos.x + childWidth);
      maxY = Math.max(maxY, childPos.y + childHeight);
    });

    const padding = 40;
    const boundaryWidth = maxX - minX + padding * 2;
    const boundaryHeight = maxY - minY + padding * 2;

    // 调整子节点位置（加上padding偏移）
    childNodes.forEach(child => {
      const childPos = finalPositions[child.id];
      if (childPos) {
        finalPositions[child.id] = {
          ...childPos,
          x: childPos.x - minX + padding,
          y: childPos.y - minY + padding
        };
      }
    });

    // 更新边界大小
    finalPositions[boundaryNode.id] = {
      x: 0,
      y: 0,
      width: boundaryWidth,
      height: boundaryHeight
    };
  });

  // 第二步：创建主布局图并使用计算好的边界大小

  // 添加参与者节点到布局
  actorNodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: 60, height: 120 });
  });

  // 添加顶层边界节点到布局（没有父节点的边界）- 使用计算好的大小
  boundaryNodes.filter(n => !n.parentNode).forEach((node) => {
    const size = finalPositions[node.id];
    dagreGraph.setNode(node.id, {
      width: size?.width || 400,
      height: size?.height || 300
    });
  });

  // 添加嵌套的边界节点到布局（有父节点的边界作为独立层级）- 使用计算好的大小
  boundaryNodes.filter(n => n.parentNode).forEach((node) => {
    const size = finalPositions[node.id];
    dagreGraph.setNode(node.id, {
      width: size?.width || 400,
      height: size?.height || 300
    });
  });

  // 添加没有父节点的顶层用例节点到布局
  useCaseNodes.filter(n => !n.parentNode).forEach((node) => {
    dagreGraph.setNode(node.id, { width: 140, height: 80 });
  });

  // 添加边用于布局
  edges.forEach((edge) => {
    const sourceNode = nodes.find(n => n.id === edge.source);
    const targetNode = nodes.find(n => n.id === edge.target);

    if (sourceNode && targetNode) {
      // 情况1: 参与者到用例/边界
      if (sourceNode.type === 'actor') {
        if (targetNode.type === 'usecase' && targetNode.parentNode) {
          // 参与者到边界内的用例 -> 连接到顶层边界
          const topBoundary = findTopBoundary(targetNode, nodes);
          if (topBoundary) {
            dagreGraph.setEdge(edge.source, topBoundary.id);
          }
        } else if (targetNode.type === 'boundary' && !targetNode.parentNode) {
          // 参与者到顶层边界
          dagreGraph.setEdge(edge.source, edge.target);
        } else if (targetNode.type === 'usecase' && !targetNode.parentNode) {
          // 参与者到顶层用例
          dagreGraph.setEdge(edge.source, edge.target);
        }
      }
      // 情况2: 用例到边界（子边界应该在父边界右边）
      else if (sourceNode.type === 'usecase' && targetNode.type === 'boundary') {
        // 这种情况通常不会出现在边的定义中，而是通过parentNode关系体现
      }
      // 情况3: 边界到边界（子边界在父边界右边）
      else if (sourceNode.type === 'boundary' && targetNode.type === 'boundary') {
        dagreGraph.setEdge(edge.source, edge.target);
      }
    }
  });

  // 为嵌套边界创建虚拟边（确保子边界在父边界右边）
  boundaryNodes.forEach((boundaryNode) => {
    if (boundaryNode.parentNode) {
      // 找到父节点（可能是边界或用例）
      const parentNode = nodes.find(n => n.id === boundaryNode.parentNode);
      if (parentNode) {
        if (parentNode.type === 'boundary') {
          // 子边界 -> 父边界：创建虚拟边确保层级
          dagreGraph.setEdge(parentNode.id, boundaryNode.id);
        } else if (parentNode.type === 'usecase') {
          // 子边界的父是用例，找到用例的父边界
          const grandParentBoundary = nodes.find(n => n.id === parentNode.parentNode);
          if (grandParentBoundary && grandParentBoundary.type === 'boundary') {
            dagreGraph.setEdge(grandParentBoundary.id, boundaryNode.id);
          }
        }
      }
    }
  });

  dagre.layout(dagreGraph);

  // 应用参与者的位置
  actorNodes.forEach((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    if (nodeWithPosition) {
      finalPositions[node.id] = {
        x: nodeWithPosition.x - 30,
        y: nodeWithPosition.y - 60,
      };
    }
  });

  // 应用所有边界节点的位置（包括嵌套的）
  boundaryNodes.forEach((boundaryNode) => {
    const nodeWithPosition = dagreGraph.node(boundaryNode.id);
    if (nodeWithPosition) {
      const size = finalPositions[boundaryNode.id];
      finalPositions[boundaryNode.id] = {
        x: nodeWithPosition.x - (size?.width || 200) / 2,
        y: nodeWithPosition.y - (size?.height || 150) / 2,
        width: size?.width,
        height: size?.height
      };
    }
  });

  // 应用顶层用例节点的位置
  useCaseNodes.filter(n => !n.parentNode).forEach((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    if (nodeWithPosition) {
      finalPositions[node.id] = {
        x: nodeWithPosition.x - 70,
        y: nodeWithPosition.y - 40,
      };
    }
  });

  // 子节点位置已在第一步中计算为相对坐标，不需要重新处理

  // 应用位置到所有节点
  const layoutedNodes = nodes.map((node) => {
    const pos = finalPositions[node.id];
    if (!pos) return node;

    const result: any = {
      ...node,
      position: { x: pos.x, y: pos.y },
    };

    // 如果有宽度和高度信息，也应用
    if (pos.width !== undefined && pos.height !== undefined) {
      result.style = {
        ...node.style,
        width: pos.width,
        height: pos.height
      };
      result.width = pos.width;
      result.height = pos.height;
    }

    return result;
  });

  return { nodes: layoutedNodes, edges };
};

// 辅助函数：找到节点的顶层边界
const findTopBoundary = (node: Node, nodes: Node[]): Node | null => {
  let current = node;
  let topBoundary: Node | null = null;

  while (current.parentNode) {
    const parent = nodes.find(n => n.id === current.parentNode);
    if (!parent) break;

    if (parent.type === 'boundary') {
      topBoundary = parent;
      // 继续向上查找，找到最顶层的边界
      if (!parent.parentNode) {
        break;
      }
    }
    current = parent;
  }

  return topBoundary;
};

// ER图布局函数（原有逻辑）
const getERLayoutedElements = (nodes: Node[], edges: Edge[]) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  // Increase separation for clearer diagrams
  // 考虑属性节点的半径，确保实体间距足够，避免属性重叠
  dagreGraph.setGraph({
    rankdir: 'LR',
    nodesep: 300,  // 适中的节点间距
    ranksep: 380,  // 适中的层级间距
    marginx: 60,   // 适中的边距
    marginy: 60
  });

  // Filter out Attribute and Cardinality nodes for the main skeleton layout
  const skeletonNodes = nodes.filter(n => n.type !== 'attribute' && n.type !== 'cardinality');

  // Filter edges that connect skeleton nodes (Entity <-> Relationship)
  const skeletonEdges = edges.filter(e => {
    const sourceNode = nodes.find(n => n.id === e.source);
    const targetNode = nodes.find(n => n.id === e.target);
    return sourceNode?.type !== 'attribute' && targetNode?.type !== 'attribute' &&
           sourceNode?.type !== 'cardinality' && targetNode?.type !== 'cardinality';
  });

  // 1. Layout the Skeleton (Entities & Relationships)
  skeletonNodes.forEach((node) => {
    // Entities and Relationships get a standard size box for layout
    dagreGraph.setNode(node.id, { width: 160, height: 100 });
  });

  skeletonEdges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  // Map to store final positions
  const finalPositions: Record<string, { x: number, y: number }> = {};

  // Apply Dagre positions to skeleton nodes
  skeletonNodes.forEach((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    finalPositions[node.id] = {
      x: nodeWithPosition.x - 80, // Center offset
      y: nodeWithPosition.y - 50,
    };
  });

  // 2. Layout Attributes Radially around their connected Entity
  // We need to group attributes by the entity they connect to
  const entityAttributes: Record<string, Node[]> = {};

  edges.forEach(edge => {
    const source = nodes.find(n => n.id === edge.source);
    const target = nodes.find(n => n.id === edge.target);

    // Check if edge connects Entity -> Attribute
    if (source?.type === 'entity' && target?.type === 'attribute') {
      if (!entityAttributes[source.id]) entityAttributes[source.id] = [];
      entityAttributes[source.id].push(target);
    }
  });

  // Calculate position for attributes
  Object.entries(entityAttributes).forEach(([entityId, attrs]) => {
    const entityPos = finalPositions[entityId];
    if (!entityPos) return;

    const centerX = entityPos.x + 80; // center of entity
    const centerY = entityPos.y + 50;

    const count = attrs.length;

    // 根据属性数量动态调整半径，确保不重叠
    // 属性节点宽度约120，高度约60，需要足够的间距
    const baseRadius = 130;  // 减小基础半径，使布局更紧凑
    const radiusIncrement = Math.max(0, (count - 4) * 10); // 超过4个属性时增加半径
    const radius = baseRadius + radiusIncrement;

    // 优化分布策略：根据属性数量选择不同的布局方式
    if (count === 1) {
      // 1个：放在上方
      const attrX = centerX - 60;
      const attrY = centerY - radius - 30;
      finalPositions[attrs[0].id] = { x: attrX, y: attrY };
    } else if (count === 2) {
      // 2个：上下分布
      attrs.forEach((attr, index) => {
        const attrX = centerX - 60;
        const attrY = centerY + (index === 0 ? -radius : radius) - 30;
        finalPositions[attr.id] = { x: attrX, y: attrY };
      });
    } else if (count === 3) {
      // 3个：上、左下、右下分布
      const positions = [
        { x: 0, y: -radius },           // 上
        { x: -radius * 0.866, y: radius * 0.5 },  // 左下
        { x: radius * 0.866, y: radius * 0.5 }    // 右下
      ];
      attrs.forEach((attr, index) => {
        const pos = positions[index];
        const attrX = centerX + pos.x - 60;
        const attrY = centerY + pos.y - 30;
        finalPositions[attr.id] = { x: attrX, y: attrY };
      });
    } else if (count === 4) {
      // 4个：四个方向分布
      const positions = [
        { x: 0, y: -radius },      // 上
        { x: radius, y: 0 },       // 右
        { x: 0, y: radius },       // 下
        { x: -radius, y: 0 }       // 左
      ];
      attrs.forEach((attr, index) => {
        const pos = positions[index];
        const attrX = centerX + pos.x - 60;
        const attrY = centerY + pos.y - 30;
        finalPositions[attr.id] = { x: attrX, y: attrY };
      });
    } else {
      // 5个或更多：圆形分布
      const angleStep = (2 * Math.PI) / count;

      attrs.forEach((attr, index) => {
        // 从顶部开始分布（-PI/2）
        const angle = index * angleStep - Math.PI / 2;
        const attrX = centerX + radius * Math.cos(angle) - 60;
        const attrY = centerY + radius * Math.sin(angle) - 30;
        finalPositions[attr.id] = { x: attrX, y: attrY };
      });
    }
  });

  // 3. Position Cardinality labels along relationship edges
  const cardinalityNodes = nodes.filter(n => n.type === 'cardinality');

  cardinalityNodes.forEach((cardNode) => {
    // Extract relationship ID from cardinality node ID
    // Format: card-source-rel-... or card-target-rel-...
    const isSource = cardNode.id.startsWith('card-source-');
    const relId = cardNode.id.replace(/^card-(source|target)-/, '');

    // Find the relationship node
    const relNode = nodes.find(n => n.id === relId);
    if (!relNode || !finalPositions[relId]) return;

    const relPos = finalPositions[relId];

    // Find connected entities for this relationship
    const relEdges = edges.filter(e =>
      (e.source === relId || e.target === relId) &&
      (nodes.find(n => n.id === e.source)?.type === 'entity' ||
       nodes.find(n => n.id === e.target)?.type === 'entity')
    );

    if (relEdges.length >= 2) {
      // Get the two entity positions
      const sourceEdge = relEdges.find(e => e.target === relId);
      const targetEdge = relEdges.find(e => e.source === relId);

      if (sourceEdge && targetEdge) {
        const sourceEntityPos = finalPositions[sourceEdge.source];
        const targetEntityPos = finalPositions[targetEdge.target];

        if (sourceEntityPos && targetEntityPos) {
          const relCenterX = relPos.x + 32; // center of relationship diamond
          const relCenterY = relPos.y + 32;

          if (isSource) {
            // Position between source entity and relationship
            const sourceCenterX = sourceEntityPos.x + 80;
            const sourceCenterY = sourceEntityPos.y + 50;
            const midX = (sourceCenterX + relCenterX) / 2;
            const midY = (sourceCenterY + relCenterY) / 2;
            finalPositions[cardNode.id] = { x: midX - 15, y: midY - 10 };
          } else {
            // Position between relationship and target entity
            const targetCenterX = targetEntityPos.x + 80;
            const targetCenterY = targetEntityPos.y + 50;
            const midX = (relCenterX + targetCenterX) / 2;
            const midY = (relCenterY + targetCenterY) / 2;
            finalPositions[cardNode.id] = { x: midX - 15, y: midY - 10 };
          }
        }
      }
    }
  });

  // Apply positions to all nodes
  const layoutedNodes = nodes.map((node) => {
    const pos = finalPositions[node.id] || node.position;
    // Removed specific sourcePosition/targetPosition to allow flexible multi-handle connections
    return {
      ...node,
      position: { x: pos.x, y: pos.y },
    };
  });

  return { nodes: layoutedNodes, edges };
};