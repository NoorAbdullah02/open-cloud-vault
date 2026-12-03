import { Module } from '@nestjs/common';
import { DriveService } from './drive.service';
import { DriveController } from './drive.controller';
import { CleanupService } from './cleanup.service';
import { CleanupController } from './cleanup.controller';
import { StorageModule } from '../storage/storage.module';
import { MediaProcessingService } from '../media/media-processing.service';
import { PosterBackfillService } from '../media/poster-backfill.service';

@Module({
  imports: [StorageModule],
  controllers: [DriveController, CleanupController],
  providers: [DriveService, CleanupService, MediaProcessingService, PosterBackfillService],
  exports: [DriveService, CleanupService, MediaProcessingService, PosterBackfillService],
})
export class DriveModule {}

