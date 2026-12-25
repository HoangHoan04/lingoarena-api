import { EntityManager, In } from 'typeorm';
import { BusinessException } from '~/common/systems/exceptions';
import { MediaAssetEntity, MediaAttachmentEntity } from '~/entities';

export type AttachmentView = { id: string; name: string; url: string; mimeType: string };

/** Thay toàn bộ tệp đính kèm của một bản ghi; chỉ nhận tệp do chính người gửi tải lên. */
export async function attachOwnedMedia(
  manager: EntityManager,
  input: {
    ownerType: string;
    ownerId: string;
    purpose: string;
    mediaAssetIds?: string[];
    userId: string;
  },
) {
  const { ownerType, ownerId, purpose, userId } = input;
  const ids = [...new Set(input.mediaAssetIds || [])];
  if (!ids.length) return;
  const owned = await manager.countBy(MediaAssetEntity, {
    id: In(ids),
    ownerId: userId,
    isDeleted: false,
  });
  if (owned !== ids.length) throw new BusinessException('Tệp đính kèm không hợp lệ');
  const repo = manager.getRepository(MediaAttachmentEntity);
  await repo.delete({ ownerType, ownerId });
  await repo.insert(
    ids.map((mediaAssetId, sortOrder) => ({
      ownerType,
      ownerId,
      purpose,
      mediaAssetId,
      sortOrder,
      createdBy: userId,
    })),
  );
}

export async function attachmentsOf(
  manager: Pick<EntityManager, 'query'>,
  ownerType: string,
  ownerIds: string[],
): Promise<Map<string, AttachmentView[]>> {
  const map = new Map<string, AttachmentView[]>();
  if (!ownerIds.length) return map;
  const rows = await manager.query(
    `SELECT t."ownerId", m.id, m."originalFilename" AS name, m."publicUrl" AS url, m."mimeType"
     FROM media_attachments t JOIN media_assets m ON m.id = t."mediaAssetId"
     WHERE t."ownerType" = $1 AND t."ownerId" = ANY($2)
       AND t."isDeleted" = false AND m."isDeleted" = false ORDER BY t."sortOrder"`,
    [ownerType, ownerIds],
  );
  for (const { ownerId, ...file } of rows) map.set(ownerId, [...(map.get(ownerId) || []), file]);
  return map;
}
