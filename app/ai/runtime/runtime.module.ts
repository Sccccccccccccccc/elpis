import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { LlmModule } from '../llm/llm.module';
import { SkillModule } from '../skill/skill.module';
import { StoreModule } from '../store/store.module';
import { ToolModule } from '../tool/tool.module';
import { ExecutorService } from './executor.service';
import { OrchestratorService } from './orchestrator.service';
import { PlannerService } from './planner.service';

@Module({
  imports: [LlmModule, SkillModule, ToolModule, AgentModule, StoreModule],
  providers: [PlannerService, ExecutorService, OrchestratorService],
  exports: [OrchestratorService],
})
export class RuntimeModule {}
