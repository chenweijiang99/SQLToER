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

function getNodeIntersection(characterNode: Node, targetNode: Node) {
  const {
    width: nodeWidth,
    height: nodeHeight,
    positionAbsolute: nodePosition,
  } = characterNode;
  const targetPosition = targetNode.positionAbsolute;

  const w = (nodeWidth ?? 0) / 2;
  const h = (nodeHeight ?? 0) / 2;

  const x2 = (nodePosition?.x ?? 0) + w;
  const y2 = (nodePosition?.y ?? 0) + h;
  const x1 = (targetPosition?.x ?? 0) + (targetNode.width ?? 0) / 2;
  const y1 = (targetPosition?.y ?? 0) + (targetNode.height ?? 0) / 2;

  const dx = x1 - x2;
  const dy = y1 - y2;

  if (dx === 0 && dy === 0) return { x: x2, y: y2 };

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

  return { x: x2 + x, y: y2 + y };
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
