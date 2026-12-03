import { Module } from '@nestjs/common';
import { Chunker } from './chunker';
import { RetrieverService } from './retriever.service';

@Module({
  providers: [Chunker, RetrieverService],
  exports: [Chunker, RetrieverService],
})
export class RagModule {}
