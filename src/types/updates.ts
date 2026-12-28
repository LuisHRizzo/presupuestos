export type UpdateJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

export type UpdateStage =
  | 'QUEUED'
  | 'CHECKING'
  | 'PULLING'
  | 'BACKING_UP'
  | 'APPLYING'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED';

export interface InstalledVersionInfo {
  label: string;
  backendImage: string;
  frontendImage: string;
  backendDigestShort: string;
  frontendDigestShort: string;
}

export interface UpdateCandidateInfo {
  candidateId: string;
  label: string;
  commitShort: string | null;
  pipelineId: number | null;
  backendDigestShort: string;
  frontendDigestShort: string;
  expiresAt: string;
  expired?: boolean;
  hasChanges: boolean;
}

export interface UpdateJob {
  jobId: string;
  auditId?: string;
  action: 'check' | 'apply';
  status: UpdateJobStatus;
  stage: UpdateStage;
  message: string;
  previousVersion: string | null;
  targetVersion: string | null;
  candidateId: string | null;
  backupDir?: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export interface UpdateStatusResponse {
  enabled: boolean;
  environment: 'DEV';
  installedVersion: InstalledVersionInfo | null;
  availableCandidate: UpdateCandidateInfo | null;
  lastCheckedAt: string | null;
  lastResult: {
    status: 'SUCCEEDED' | 'FAILED';
    action: 'check' | 'apply';
    message: string;
    at: string;
    backupDir?: string | null;
  } | null;
  activeJob: UpdateJob | null;
  lastJob: UpdateJob | null;
}
