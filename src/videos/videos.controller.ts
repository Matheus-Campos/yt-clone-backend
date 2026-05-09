import { Controller, Post, Body } from '@nestjs/common';
import { VideosService } from './videos.service';
import { CreateVideoDto } from './dto/create-video.dto';
import { Video } from './video.entity';

@Controller('videos')
export class VideosController {
  constructor(private readonly videosService: VideosService) {}

  @Post()
  upload(@Body() dto: CreateVideoDto): Promise<Video> {
    return this.videosService.create(dto);
  }
}
