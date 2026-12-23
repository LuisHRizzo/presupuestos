export function aggregateDeliveredByMaterial(deliveryNotes) {
  const totals = {};
  for (const note of deliveryNotes || []) {
    if (note.status === 'ANULADO') continue;
    for (const item of note.items || []) {
      if (!item.projectMaterialId) continue;
      totals[item.projectMaterialId] =
        (totals[item.projectMaterialId] || 0) + (Number(item.quantityDelivered) || 0);
    }
  }
  return totals;
}

export function buildDeliveryNoteItemsPayload({
  requestedItems,
  projectMaterials,
  deliveredByMaterialId,
}) {
  const matMap = new Map(projectMaterials.map((m) => [m.id, m]));
  const seenIds = new Set();
  const built = [];

  for (const reqItem of requestedItems) {
    const matId = Number(reqItem.projectMaterialId);
    if (seenIds.has(matId)) {
      throw new Error(`El material ID ${matId} está repetido en el remito.`);
    }
    seenIds.add(matId);

    const mat = matMap.get(matId);
    if (!mat) {
      throw new Error(`Material ID ${matId} no pertenece a este proyecto.`);
    }

    const qty = Number(reqItem.quantityDelivered) || 0;
    if (qty <= 0) {
      throw new Error(`La cantidad a entregar de "${mat.descripcion}" debe ser mayor a 0.`);
    }

    const alreadyDelivered = Number(deliveredByMaterialId[matId] || 0);
    const pendingBefore = Math.max(mat.cantidad - alreadyDelivered, 0);
    if (qty > pendingBefore) {
      throw new Error(
        `No podés entregar ${qty} de "${mat.descripcion}" (pendiente: ${pendingBefore}).`,
      );
    }

    built.push({
      projectMaterialId: mat.id,
      codigo: mat.codigo || null,
      descripcion: mat.descripcion,
      unidad: mat.unidad || 'u',
      quantityOrdered: mat.cantidad,
      quantityDelivered: qty,
      quantityPendingAfter: Math.max(pendingBefore - qty, 0),
      serialNumbers: reqItem.serialNumbers?.trim() || null,
    });
  }

  return built;
}

export function resolveNextMaterialStatus(currentStatus, orderedQty, deliveredQty) {
  if (deliveredQty >= orderedQty) return 'ENTREGADO';
  if (deliveredQty > 0) {
    if (['PENDIENTE', 'PEDIDO', 'EN_DEPOSITO', 'ENTREGADO'].includes(currentStatus)) {
      return 'EN_OBRA';
    }
    return currentStatus;
  }
  if (currentStatus === 'ENTREGADO') return 'EN_DEPOSITO';
  return currentStatus;
}
