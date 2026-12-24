# Skill toggles

Four switches on this plugin's own detail page (Plugins → 技能开关 → 设置):

- **Office 文档技能** — enables or disables the `@deepseek-ai/dsh-skill-office` plugin row (the `office` skill and its document render/convert tools).
- **推荐技能** — enables or disables both `@deepseek-ai/dsh-creation-recommendations` and `@deepseek-ai/dsh-plugin-recommendations` together (the `personalized-pages` and `official-plugins` skills).
- **子智能体工具组** — hides the six subagent tools (`subagent`, `subagent_fork`, `list_agents`, `send_message`, `wait_agent`, `list_subagent_models`) from every Agent's tool schemas and shadows the unconditional subagent runtime contexts (`subagent:identity`, `tool:subagent:depth`, `tool:subagent_fork:depth`).
- **定时任务工具组** — hides the four schedule tools (`schedule_create`, `schedule_edit`, `schedule_list`, `schedule_view`) from every Agent's tool schemas.

Disabling a row removes that skill's entry from the agent's skill catalog. The switches act on the whole profile and take effect immediately (or after restart when the host reports `restart-required`).

The two tool-group switches are stored as volatile fields on this bundle's own profile entry and apply per-Agent tool restrictions and context shadows immediately — no restart needed, and the hidden tools leave the next request's schema. Both default to off (hidden).
