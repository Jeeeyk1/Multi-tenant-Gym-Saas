import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../common/prisma/prisma.service';
import { SignupRequestStatus } from '../../../../common/enums';
import type { AuditInTransaction } from '../../../admin-audit/application/services/admin-audit.service';

export interface CreateSignupRequestInput {
  gymName: string;
  ownerName: string;
  email: string;
  phone: string;
  planInterest?: string;
}

@Injectable()
export class LeadsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateSignupRequestInput) {
    return this.prisma.signupRequest.create({ data: input });
  }

  list() {
    return this.prisma.signupRequest.findMany({ orderBy: { createdAt: 'desc' } });
  }

  findById(id: string) {
    return this.prisma.signupRequest.findUnique({ where: { id } });
  }

  /** `audit` runs in the same transaction, so the change and its audit entry commit together. */
  updateStatus(id: string, status: SignupRequestStatus, notes?: string, audit?: AuditInTransaction) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.signupRequest.update({
        where: { id },
        data: { status, ...(notes !== undefined ? { notes } : {}) },
      });
      await audit?.(tx);
      return updated;
    });
  }

  findGym(gymId: string) {
    return this.prisma.gym.findUnique({ where: { id: gymId }, select: { id: true } });
  }

  markConverted(id: string, gymId: string, audit?: AuditInTransaction) {
    return this.prisma.$transaction(async (tx) => {
      const converted = await tx.signupRequest.update({
        where: { id },
        data: { status: SignupRequestStatus.CONVERTED, convertedGymId: gymId },
      });
      await audit?.(tx);
      return converted;
    });
  }
}
