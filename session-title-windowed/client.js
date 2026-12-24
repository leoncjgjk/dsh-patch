window.__ModuleLoader__.load({
  id: '@local/session-title-windowed',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'sessionTitleWindowedForm';
    const DICT = {
      zh: {
        targetWords: '目标词数（英文标题单词数）',
        targetCjkCharacters: '目标字数（中文标题汉字数）',
        headMessages: '开头保留消息数',
        maxInputBytes: '输入字节上限',
        maxOutputTokens: '输出 Token 上限',
        timeoutMs: '请求超时（毫秒）',
        save: '保存',
        loading: '正在加载配置…',
        noForm: '没有可编辑的配置。',
        hint: '保存后立即生效，并写回 profile 补丁，无需重启。',
      },
      en: {
        targetWords: 'Target words (English title)',
        targetCjkCharacters: 'Target CJK characters (Chinese title)',
        headMessages: 'Head messages kept',
        maxInputBytes: 'Max input bytes',
        maxOutputTokens: 'Max output tokens',
        timeoutMs: 'Request timeout (ms)',
        save: 'Save',
        loading: 'Loading configuration…',
        noForm: 'No editable configuration.',
        hint: 'Changes apply immediately and persist to the profile patch without a restart.',
      },
    };
    const FIELDS = [
      { key: 'targetWords', min: 1 },
      { key: 'targetCjkCharacters', min: 1 },
      { key: 'headMessages', min: 0 },
      { key: 'maxInputBytes', min: 1 },
      { key: 'maxOutputTokens', min: 1 },
      { key: 'timeoutMs', min: 1000 },
    ];
    function draftFrom(values) {
      const d = {};
      for (const f of FIELDS) d[f.key] = values && values[f.key] !== undefined ? String(values[f.key]) : '';
      return d;
    }
    // Shared editor: props { values, onSubmit(payload), t }. onSubmit receives
    // parsed numbers for all six fields and settles after the Host accepted
    // (or refused) the write.
    function FieldsForm(props) {
      const [draft, setDraft] = React.useState(() => draftFrom(props.values));
      const [busy, setBusy] = React.useState(false);
      React.useEffect(() => { setDraft(draftFrom(props.values)); }, [props.values]);
      const invalid = FIELDS.some(f => !/^\d+$/.test(draft[f.key]) || Number(draft[f.key]) < f.min);
      const save = () => {
        if (invalid || busy) return;
        const payload = {};
        for (const f of FIELDS) payload[f.key] = Number(draft[f.key]);
        setBusy(true);
        Promise.resolve(props.onSubmit(payload)).finally(() => setBusy(false));
      };
      return h('div', { style: { display: 'grid', gap: 8, maxWidth: 420 } },
        ...FIELDS.map(f => h('label', { key: f.key, style: { display: 'grid', gap: 2 } },
          h('span', null, props.t(f.key)),
          h('input', {
            type: 'number', min: f.min, value: draft[f.key],
            onChange: (e) => setDraft(d => ({ ...d, [f.key]: e.target.value })),
          }))),
        h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
          h('button', { type: 'button', disabled: invalid || busy, onClick: save }, props.t('save')),
          h('span', { style: { fontSize: 12, opacity: 0.7 } }, props.t('hint'))));
    }
    function apply(ctx) {
      // Register the form labels. During an HMR swap the previous generation's
      // disposer can run after this register, and a duplicate (ns, locale)
      // throws; fall back to reading the dictionaries directly so one race
      // never retires the whole module.
      let t;
      try {
        ctx.locale.register(NS, DICT);
        t = ctx.locale.bind(NS);
      } catch (e) {
        t = (key) => {
          const active = ctx.locale.getLocale().active;
          return (DICT[active] && DICT[active][key]) ?? DICT.en[key] ?? key;
        };
      }
      // A keyed slot throws on a same-key same-priority clash, and a throwing
      // inject callback retires the injection permanently. During an HMR swap
      // the previous generation's entry can still occupy the cell, so fall
      // back to priority 1 (no clash; the stale entry keeps rendering until
      // its disposal cascade clears it, then this one takes over).
      function registerSlot(name, key, Component) {
        let disposed;
        try {
          disposed = ctx.slots.register({ name, key }, Component);
        } catch (e) {
          try {
            disposed = ctx.slots.register({ name, key, priority: 1 }, Component);
          } catch (e2) {
            console.error(`[session-title-windowed] ${name} register failed`, e2);
          }
        }
        return () => { if (disposed) disposed(); };
      }
      // Row page: the canonical volatile-field editor. The owner passes a
      // ConfigPageForm whose snapshot keeps accepted values in state.value.
      function injectRow() {
        const key = '@local/session-title-windowed#session-title-windowed';
        const RowConfig = (pageProps) => {
          const form = pageProps.form;
          if (!form) return h('p', null, t('noForm'));
          const state = form.state || {};
          if (state.status === 'loading') return h('p', null, t('loading'));
          if (state.status === 'unavailable') return h('p', null, t('noForm'));
          return h(FieldsForm, {
            values: state.value,
            t,
            onSubmit: (payload) => form.mutate(FIELDS.map(f => ({ op: 'set', path: [f.key], value: payload[f.key] })), state.revision),
          });
        };
        return registerSlot('plugins.row.config', key, (pageProps) => h(RowConfig, pageProps));
      }
      // Bundle settings tab: the owner renders plugins.bundle.config with
      // { view: 'page' } and no form, so read values over remote settings and
      // write them back with revision fencing (skill-toggles pattern).
      function injectBundle() {
        const key = '@local/session-title-windowed';
        const settings = ctx.remote.settings;
        const BundleConfig = () => {
          const [snap, setSnap] = React.useState(null);
          const refresh = React.useCallback(async () => {
            const res = await settings.describe();
            const namespaces = res.ok ? (res.value.namespaces ?? []) : [];
            const ns = namespaces.find(n => n.ns === 'session-title-windowed');
            if (!ns) { setSnap({ missing: true }); return; }
            setSnap({ values: ns.value ?? {}, revision: ns.revision });
          }, []);
          React.useEffect(() => { refresh(); }, [refresh]);
          if (snap === null) return h('p', null, t('loading'));
          if (snap.missing) return h('p', null, t('noForm'));
          return h(FieldsForm, {
            values: snap.values,
            t,
            onSubmit: async (payload) => {
              const res = await settings.update('session-title-windowed', payload, snap.revision);
              if (res.ok) refresh();
            },
          });
        };
        return registerSlot('plugins.bundle.config', key, (pageProps) => h(BundleConfig, pageProps));
      }
      try { ctx.slots.inject('plugins.row.config', injectRow); } catch (e) { console.error('[session-title-windowed] row config inject failed', e); }
      try { ctx.slots.inject('plugins.bundle.config', injectBundle); } catch (e) { console.error('[session-title-windowed] bundle config inject failed', e); }
    }
    return {
      inject: ['slots', 'locale', 'remote', 'remote:settings'],
      apply,
    };
  },
});
