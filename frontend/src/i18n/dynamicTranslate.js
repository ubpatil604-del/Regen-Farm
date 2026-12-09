export async function translateAdvisoryResultToKn(record, translateFn) {
  if (!record) return record;
  const flat = [];
  const push = (val) => {
    const idx = flat.length;
    flat.push(String(val || ''));
    return idx;
  };

  const calIdx = push(record.calcareous_risk_note);
  const adv = record.advisory || {};
  const advIdx = {
    what_to_do: push(adv.what_to_do),
    when_to_do: push(adv.when_to_do),
    why_recommended: push(adv.why_recommended),
    expected_benefit: push(adv.expected_benefit),
    risk_caveats: push(adv.risk_caveats),
    alternative_action: push(adv.alternative_action),
  };

  const stageIdx = (record.rabi_calendar || []).map((st) => ({
    window: push(st.window),
    title: push(st.title),
    watch_for: push(st.watch_for),
    key_actions: (st.key_actions || []).map((a) => push(a)),
  }));

  const planIdx = (record.three_year_plan || []).map((yr) => ({
    season_focus: push(yr.season_focus),
    cropping_sequence: push(yr.cropping_sequence),
    tillage_and_residue: push(yr.tillage_and_residue),
    bio_inputs: push(yr.bio_inputs),
    expected_soil_outcome: push(yr.expected_soil_outcome),
  }));

  const out = await translateFn(flat, 'kn');

  return {
    ...record,
    calcareous_risk_note: out[calIdx],
    advisory: {
      ...adv,
      what_to_do: out[advIdx.what_to_do],
      when_to_do: out[advIdx.when_to_do],
      why_recommended: out[advIdx.why_recommended],
      expected_benefit: out[advIdx.expected_benefit],
      risk_caveats: out[advIdx.risk_caveats],
      alternative_action: out[advIdx.alternative_action],
    },
    rabi_calendar: (record.rabi_calendar || []).map((st, i) => ({
      ...st,
      window: out[stageIdx[i].window],
      title: out[stageIdx[i].title],
      watch_for: out[stageIdx[i].watch_for],
      key_actions: stageIdx[i].key_actions.map((idx) => out[idx]),
    })),
    three_year_plan: (record.three_year_plan || []).map((yr, i) => ({
      ...yr,
      season_focus: out[planIdx[i].season_focus],
      cropping_sequence: out[planIdx[i].cropping_sequence],
      tillage_and_residue: out[planIdx[i].tillage_and_residue],
      bio_inputs: out[planIdx[i].bio_inputs],
      expected_soil_outcome: out[planIdx[i].expected_soil_outcome],
    })),
  };
}

export async function translateLeafScanResultToKn(record, translateFn) {
  if (!record) return record;
  const flat = [];
  const push = (val) => {
    const idx = flat.length;
    flat.push(String(val || ''));
    return idx;
  };

  const subjIdx = push(record.detected_subject);
  const reasonIdx = push(record.verification_reason);
  const boundsIdx = push(record.confidence_bounds);
  const limIdx = push(record.limitations);
  const actionsIdx = (record.recommended_actions || []).map((a) => push(a));

  const di = record.disease_info || null;
  const diIdx = di
    ? {
        causal_agent: push(di.causal_agent),
        overview: push(di.overview),
        favorable_conditions: push(di.favorable_conditions),
        recovery_outlook: push(di.recovery_outlook),
        symptoms: (di.symptoms || []).map((s) => push(s)),
        precautions: (di.precautions || []).map((p) => push(p)),
        preventive_measures: (di.preventive_measures || []).map((p) => push(p)),
        related_risks: (di.related_risks || []).map((r) => push(r)),
      }
    : null;

  const out = await translateFn(flat, 'kn');

  return {
    ...record,
    detected_subject: out[subjIdx],
    verification_reason: out[reasonIdx],
    confidence_bounds: out[boundsIdx],
    limitations: out[limIdx],
    recommended_actions: actionsIdx.map((idx) => out[idx]),
    disease_info: di
      ? {
          ...di,
          causal_agent: out[diIdx.causal_agent],
          overview: out[diIdx.overview],
          favorable_conditions: out[diIdx.favorable_conditions],
          recovery_outlook: out[diIdx.recovery_outlook],
          symptoms: diIdx.symptoms.map((idx) => out[idx]),
          precautions: diIdx.precautions.map((idx) => out[idx]),
          preventive_measures: diIdx.preventive_measures.map((idx) => out[idx]),
          related_risks: diIdx.related_risks.map((idx) => out[idx]),
        }
      : null,
  };
}
