/** Host half of the skill-toggles bundle: hides subagent/schedule tool schemas and stale subagent runtime context per Agent. */
import Schema from '@deepseek-ai/schemastery';

export const Config = Schema.object({
  /** Offer the subagent tool family (subagent, subagent_fork, list_agents, send_message, wait_agent, list_subagent_models). */
  subagentTools: Schema.boolean().default(false).volatile(),
  /** Offer the schedule tool family (schedule_create, schedule_edit, schedule_list, schedule_view). */
  scheduleTools: Schema.boolean().default(false).volatile(),
});

const SUBAGENT_TOOLS = ['subagent', 'subagent_fork', 'list_agents', 'send_message', 'wait_agent', 'list_subagent_models'];
const SCHEDULE_TOOLS = ['schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view'];
/** Tool plugins register these contexts unconditionally; shadow them in the Agent scope while the tools are hidden. */
const SUBAGENT_CONTEXTS = ['subagent:identity', 'tool:subagent:depth', 'tool:subagent_fork:depth'];

export function apply(ctx, config) {
  /** Per-Agent restriction and context-shadow disposers. */
  const states = new Map();
  const release = (agent) => {
    const state = states.get(agent);
    if (state === undefined) return;
    states.delete(agent);
    state.restriction?.();
    for (const dispose of state.shadows) dispose();
  };
  const sync = (agent) => {
    release(agent);
    const subagentOff = !config.subagentTools.get();
    const deny = [];
    const shadows = [];
    if (subagentOff) {
      deny.push(...SUBAGENT_TOOLS);
      const systemPrompt = agent.ctx.systemPrompt;
      for (const name of SUBAGENT_CONTEXTS) {
        shadows.push(systemPrompt.context({
          name,
          order: systemPrompt.getContextOrder('SUBAGENT_DELEGATION'),
          required: true,
          interpolate: false,
          text: '',
        }));
      }
    }
    if (!config.scheduleTools.get()) deny.push(...SCHEDULE_TOOLS);
    const restriction = deny.length > 0 ? agent.ctx.tools.restrict({ deny }) : undefined;
    if (restriction !== undefined || shadows.length > 0) states.set(agent, { restriction, shadows });
  };
  for (const agent of ctx.get('agents')?.list() ?? []) sync(agent);
  ctx.on('agent/created', ({ agent }) => {
    sync(agent);
    return undefined;
  });
  ctx.on('agent/disposed', ({ agent }) => {
    release(agent);
  });
  ctx.on('loader/volatile-update', (paths) => {
    if (!paths.some(path => path[0] === 'subagentTools' || path[0] === 'scheduleTools')) return;
    for (const agent of ctx.get('agents')?.list() ?? []) sync(agent);
  });
  ctx.effect(() => () => {
    for (const agent of [...states.keys()]) release(agent);
  }, 'skill-toggles.tool-masks');
}
