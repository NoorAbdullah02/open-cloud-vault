import { Module } from '@nestjs/common';
import { DriveService } from './drive.service';
import { DriveController } from './drive.controller';
import { CleanupService } from './cleanup.service';
import { CleanupController } from './cleanup.controller';
import { StorageModule } from '../storage/storage.module';
import { MediaProcessingService } from '../media/media-processing.service';

@Module({
  imports: [StorageModule],
  controllers: [DriveController, CleanupController],
  providers: [DriveService, CleanupService, MediaProcessingService],
  exports: [DriveService, CleanupService, MediaProcessingService],
})
export class DriveModule {}

