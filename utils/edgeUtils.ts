import { Position, Node } from 'reactflow';

// Returns the intersection point of a line between two nodes and the boundary of one of them
function getEdgeParams(source: Node, target: Node) {
  const sourceIntersectionPoint = getNodeIntersection(source, target);
  const targetIntersectionPoint = getNodeIntersection(target, source);

  return {
    sx: sourceIntersectionPoint.x,
    sy: sourceIntersectionPoint.y,
    tx: targetIntersectionPoint.x,
    ty: targetIntersectionPoint.y,
    sourcePos: getEdgePosition(source, sourceIntersectionPoint),
    targetPos: getEdgePosition(target, targetIntersectionPoint),
  };
}

// 计算椭圆边界上的交点
function getEllipseIntersection(
  centerX: number,
  centerY: number,
  radiusX: number,
  radiusY: number,
  targetX: number,
  targetY: number
) {
  const dx = targetX - centerX;
  const dy = targetY - centerY;

  if (dx === 0 && dy === 0) return { x: centerX, y: centerY };

  // 使用参数方程计算椭圆边界交点
  // 椭圆方程: (x/a)^2 + (y/b)^2 = 1
  // 直线方程: y = (dy/dx) * x (从中心出发)
  // 联立求解得到 t = 1 / sqrt((dx/a)^2 + (dy/b)^2)
  const t = 1 / Math.sqrt((dx * dx) / (radiusX * radiusX) + (dy * dy) / (radiusY * radiusY));

  return {
    x: centerX + dx * t,
    y: centerY + dy * t,
  };
}

// 计算菱形边界上的交点
function getDiamondIntersection(
  centerX: number,
  centerY: number,
  halfWidth: number,
  halfHeight: number,
  targetX: number,
  targetY: number
) {
  const dx = targetX - centerX;
  const dy = targetY - centerY;

  if (dx === 0 && dy === 0) return { x: centerX, y: centerY };

  // 菱形的四条边可以用 |x/w| + |y/h| = 1 表示
  // 计算直线与菱形边界的交点
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // 计算缩放因子 t，使得点 (dx*t, dy*t) 在菱形边界上
  const t = 1 / (absDx / halfWidth + absDy / halfHeight);

  return {
    x: centerX + dx * t,
    y: centerY + dy * t,
  };
}

function getNodeIntersection(characterNode: Node, targetNode: Node) {
  const {
    width: nodeWidth,
    height: nodeHeight,
    positionAbsolute: nodePosition,
  } = characterNode;
  const targetPosition = targetNode.positionAbsolute;

  const w = (nodeWidth ?? 0) / 2;
  const h = (nodeHeight ?? 0) / 2;

  const centerX = (nodePosition?.x ?? 0) + w;
  const centerY = (nodePosition?.y ?? 0) + h;
  const targetCenterX = (targetPosition?.x ?? 0) + (targetNode.width ?? 0) / 2;
  const targetCenterY = (targetPosition?.y ?? 0) + (targetNode.height ?? 0) / 2;

  // 根据节点类型选择不同的边界计算方法
  const nodeType = characterNode.type;

  if (nodeType === 'attribute') {
    // 属性节点是椭圆形
    return getEllipseIntersection(centerX, centerY, w, h, targetCenterX, targetCenterY);
  } else if (nodeType === 'relationship') {
    // 关系节点是菱形
    return getDiamondIntersection(centerX, centerY, w, h, targetCenterX, targetCenterY);
  } else if (nodeType === 'cardinality') {
    // 基数标签是圆形（椭圆的特例）
    const radius = Math.min(w, h);
    return getEllipseIntersection(centerX, centerY, radius, radius, targetCenterX, targetCenterY);
  }

  // 默认使用矩形边界计算（实体节点）
  const dx = targetCenterX - centerX;
  const dy = targetCenterY - centerY;

  if (dx === 0 && dy === 0) return { x: centerX, y: centerY };

  const slope = dy / dx;
  const absSlope = Math.abs(slope);
  const nodeSlope = h / w;

  let x, y;
  if (absSlope <= nodeSlope) {
    x = dx > 0 ? w : -w;
    y = x * slope;
  } else {
    y = dy > 0 ? h : -h;
    x = y / slope;
  }

  return { x: centerX + x, y: centerY + y };
}

function getEdgePosition(node: Node, intersectionPoint: { x: number; y: number }) {
  const n = node.positionAbsolute;
  const w = node.width ?? 0;
  const h = node.height ?? 0;

  if (intersectionPoint.x <= (n?.x ?? 0) + 1) return Position.Left;
  if (intersectionPoint.x >= (n?.x ?? 0) + w - 1) return Position.Right;
  if (intersectionPoint.y <= (n?.y ?? 0) + 1) return Position.Top;
  if (intersectionPoint.y >= (n?.y ?? 0) + h - 1) return Position.Bottom;

  return Position.Top;
}

export function getFloatingEdgeParams(source: Node, target: Node) {
  return getEdgeParams(source, target);
}
