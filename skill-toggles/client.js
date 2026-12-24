window.__ModuleLoader__.load({
  id: '@local/skill-toggles',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'skillToggles';
    const DICT = {
      zh: {
        officeTitle: 'Office 文档技能',
        officeDesc: '文档创建、渲染与转换（@deepseek-ai/dsh-skill-office）',
        recsTitle: '推荐技能',
        recsDesc: '页面提案与官方插件推荐（dsh-creation-recommendations + dsh-plugin-recommendations）',
        subagentTitle: '子智能体工具组',
        subagentDesc: 'subagent / subagent_fork / list_agents / send_message / wait_agent / list_subagent_models',
        scheduleTitle: '定时任务工具组',
        scheduleDesc: 'schedule_create / schedule_edit / schedule_list / schedule_view',
        on: '已启用',
        off: '已停用',
        missing: '未找到对应插件条目',
      },
      en: {
        officeTitle: 'Office skill',
        officeDesc: 'Document create, render and convert (@deepseek-ai/dsh-skill-office)',
        recsTitle: 'Recommendation skills',
        recsDesc: 'Page proposals and official plugin recommendations (dsh-creation-recommendations + dsh-plugin-recommendations)',
        subagentTitle: 'Subagent tools',
        subagentDesc: 'subagent / subagent_fork / list_agents / send_message / wait_agent / list_subagent_models',
        scheduleTitle: 'Schedule tools',
        scheduleDesc: 'schedule_create / schedule_edit / schedule_list / schedule_view',
        on: 'Enabled',
        off: 'Disabled',
        missing: 'Plugin rows not found',
      },
    };
    const OFFICE_MODULES = ['@deepseek-ai/dsh-skill-office'];
    const RECS_MODULES = ['@deepseek-ai/dsh-creation-recommendations', '@deepseek-ai/dsh-plugin-recommendations'];

    function apply(ctx) {
      const remote = ctx.remote.pluginManager;
      const settings = ctx.remote.settings;
      const OWN_NS = 'skill-toggles';
      ctx.locale.register(NS, DICT);
      const t = ctx.locale.bind(NS);

      function ToggleSwitch(props) {
        return h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': props.on ? 'true' : 'false',
          onClick: props.onToggle,
          style: {
            flex: '0 0 auto', width: 34, height: 20, borderRadius: 10, border: 'none', padding: 0,
            cursor: 'pointer', position: 'relative',
            background: props.on ? 'var(--dsw-alias-brand-primary, #247bbf)' : 'var(--dsw-alias-border-l3, #555)',
            transition: 'background .15s',
          },
        }, h('span', {
          style: {
            position: 'absolute', top: 2, left: props.on ? 16 : 2, width: 16, height: 16,
            borderRadius: '50%', background: '#fff', transition: 'left .15s',
          },
        }));
      }

      function ToggleRow(props) {
        const missing = props.entries.length === 0;
        const someOn = props.entries.some(e => e.enabled);
        const onToggle = async () => {
          if (missing) return;
          const target = !someOn;
          for (const entry of props.entries) await remote.setPluginEnabled(entry.entryId, target);
          props.onRefresh();
        };
        return h(RowShell, { title: props.title, desc: props.desc, missing, on: someOn, onToggle });
      }

      function RowShell(props) {
        return h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0',
            borderBottom: '1px solid var(--dsw-alias-border-l2, #333)',
          },
        }, h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
          h('div', { style: { fontSize: 'var(--dsw-font-xs-13, 13px)', color: 'var(--dsw-alias-label-primary, #eee)' } },
            props.title,
            props.missing ? h('span', { style: { marginLeft: 8, color: 'var(--dsw-alias-label-tertiary, #888)' } }, t('missing')) : null,
          ),
          h('div', { style: { fontSize: 'var(--dsw-font-xs-13, 12px)', color: 'var(--dsw-alias-label-tertiary, #888)', marginTop: 2 } },
            props.desc,
          ),
        ), h('span', { style: { fontSize: 'var(--dsw-font-xs-13, 12px)', color: 'var(--dsw-alias-label-secondary, #aaa)', flex: '0 0 auto' } },
          props.missing ? '' : (props.on ? t('on') : t('off')),
        ), h(ToggleSwitch, { on: props.on, onToggle: props.onToggle }));
      }

      function SkillToggles(props) {
        const [rows, setRows] = React.useState(null);
        const refresh = React.useCallback(async () => {
          const [res, descRes] = await Promise.all([remote.listPlugins(), settings.describe()]);
          const byModule = new Map();
          for (const p of res.ok ? res.value : []) byModule.set(p.moduleName, p);
          const pick = modules => modules
            .map(m => byModule.get(m))
            .filter(Boolean)
            .map(p => ({ entryId: p.entryId, enabled: p.enabled }));
          const namespaces = descRes.ok ? (descRes.value.namespaces ?? []) : [];
          const ns = namespaces.find(n => n.ns === OWN_NS);
          const value = ns?.value ?? {};
          setRows({
            office: pick(OFFICE_MODULES), recs: pick(RECS_MODULES),
            subagent: Boolean(value.subagentTools), schedule: Boolean(value.scheduleTools),
          });
        }, []);
        React.useEffect(() => { refresh(); }, [refresh]);
        const setToolField = React.useCallback((field, next) => {
          settings.update(OWN_NS, { [field]: next }, undefined).then(res => { if (res.ok) refresh(); }, () => {});
        }, [refresh]);
        const subject = props.subject;
        if (!subject || subject.kind !== 'bundle' || subject.pkg.name !== '@local/skill-toggles') return null;
        if (!rows) return null;
        return h('section', { style: { marginBottom: 16 } },
          h(ToggleRow, { title: t('officeTitle'), desc: t('officeDesc'), entries: rows.office, onRefresh: refresh }),
          h(ToggleRow, { title: t('recsTitle'), desc: t('recsDesc'), entries: rows.recs, onRefresh: refresh }),
          h(RowShell, {
            title: t('subagentTitle'), desc: t('subagentDesc'), missing: false,
            on: rows.subagent, onToggle: () => setToolField('subagentTools', !rows.subagent),
          }),
          h(RowShell, {
            title: t('scheduleTitle'), desc: t('scheduleDesc'), missing: false,
            on: rows.schedule, onToggle: () => setToolField('scheduleTools', !rows.schedule),
          }),
        );
      }

      ctx.slots.inject('plugins.bundle.settings', () => ctx.slots.register({
        name: 'plugins.bundle.settings', id: 'skill-toggles', order: 10,
      }, SkillToggles));
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote:pluginManager', 'remote:settings'],
      apply,
    };
  },
});
