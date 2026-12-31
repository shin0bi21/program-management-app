import { auditEditsSchema } from '../../../../common/contracts/audit.schemas.ts';
import { youthParamsSchema } from '../../common/contracts/youth.schemas.ts';

export const youthAuditQuerySchema = {
  ...youthParamsSchema,
  response: { 200: auditEditsSchema },
};
