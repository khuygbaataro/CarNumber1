const Settings = require('../models/Settings');

/**
 * A number, or null when the field was cleared.
 *
 * Clearing has to reach the database here. Everywhere else in this file an
 * empty value means "no change", but the credit policy is the one place
 * where an unset number is a decision — it is what stops the site quoting
 * anybody — so '' and null are written through rather than skipped.
 */
const numberOrNull = (value, { min = 0, max = Infinity } = {}) => {
  if (value === null || value === '' || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
};

/** Validates and flattens the credit policy into dot-notation $set keys. */
const applyCreditPolicy = (policy, $set) => {
  if (policy.enabled !== undefined) {
    $set['creditPolicy.enabled'] = Boolean(policy.enabled);
  }
  if (policy.dtiLimit !== undefined) {
    // A share, not a percentage: 0.45, never 45. Anything at or above 1
    // would hand a buyer's whole wage to the instalment.
    $set['creditPolicy.dtiLimit'] = numberOrNull(policy.dtiLimit, { min: 0.01, max: 0.99 });
  }
  if (policy.monthlyRatePercent !== undefined) {
    $set['creditPolicy.monthlyRatePercent'] = numberOrNull(policy.monthlyRatePercent, {
      min: 0,
      max: 20,
    });
  }
  if (policy.termMonths !== undefined) {
    $set['creditPolicy.termMonths'] = numberOrNull(policy.termMonths, { min: 1, max: 120 });
  }
  if (policy.maxDownPercent !== undefined) {
    $set['creditPolicy.maxDownPercent'] = numberOrNull(policy.maxDownPercent, {
      min: 0,
      max: 100,
    });
  }
  if (policy.minScore !== undefined) {
    // A rating score, so the range is the scale's, not a percentage's.
    $set['creditPolicy.minScore'] = numberOrNull(policy.minScore, { min: 0, max: 1000 });
  }
  if (policy.coBorrowerBelowPercent !== undefined) {
    // The house rule's own threshold. Zero is a real setting — it means
    // the house has stopped asking for a second borrower.
    $set['creditPolicy.coBorrowerBelowPercent'] = numberOrNull(policy.coBorrowerBelowPercent, {
      min: 0,
      max: 100,
    });
  }
  if (policy.documentRetentionDays !== undefined) {
    $set['creditPolicy.documentRetentionDays'] = numberOrNull(policy.documentRetentionDays, {
      min: 1,
      max: 3650,
    });
  }
  if (Array.isArray(policy.scoreTiers)) {
    // Sorted high to low so the lookup is a find() rather than a scan, and
    // so the admin screen always shows them in the order they are read.
    $set['creditPolicy.scoreTiers'] = policy.scoreTiers
      .map((tier) => ({
        minScore: Number(tier?.minScore),
        label: String(tier?.label || '').slice(0, 60),
        minDownPercent: Number(tier?.minDownPercent),
      }))
      .filter(
        (tier) =>
          Number.isFinite(tier.minScore) &&
          Number.isFinite(tier.minDownPercent) &&
          tier.minDownPercent >= 0 &&
          tier.minDownPercent <= 100
      )
      .sort((a, b) => b.minScore - a.minScore)
      .slice(0, 12);
  }
};

/**
 * What the public site is allowed to know about the credit policy: whether
 * the button is on. The limits, the rate and the score bands stay inside.
 *
 * Not for secrecy's sake — the showroom will tell anyone its rates. It is
 * that a form which publishes the threshold it checks against is a form
 * people fill in backwards, and the figure that gets typed in then is not
 * the one the statement will show.
 */
const publicPolicy = (policy) => ({ enabled: Boolean(policy?.enabled) });

// GET /api/settings  (public — drives header, footer, contact, banner, loan)
const getSettings = async (req, res, next) => {
  try {
    const settings = await Settings.getSingleton();
    const data = settings.toObject();
    data.creditPolicy = publicPolicy(data.creditPolicy);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// GET /api/settings/full  (admin) — the same document, nothing held back.
const getSettingsFull = async (req, res, next) => {
  try {
    const settings = await Settings.getSingleton();
    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

// PUT /api/settings  (protected) — partial update.
// Uses $set with dot-notation so nested fields (contact/social/loan) persist
// reliably (assigning a whole nested object on a Mongoose doc can be missed
// by change tracking).
const updateSettings = async (req, res, next) => {
  try {
    const {
      companyName,
      logo,
      banner,
      contact,
      social,
      loan,
      about,
      workingHours,
      postPerks,
      testimonials,
      partners,
      images,
      creditPolicy,
    } = req.body;
    const $set = {};

    if (companyName !== undefined) $set.companyName = companyName;
    if (logo !== undefined) $set.logo = logo;
    if (banner !== undefined) $set.banner = banner;
    if (about !== undefined) $set.about = String(about).slice(0, 2000);
    if (workingHours !== undefined) $set.workingHours = String(workingHours).slice(0, 200);
    // Cleared on purpose means cleared: an empty array is written, not
    // ignored, so the showroom can take a line off every post.
    if (Array.isArray(postPerks)) {
      $set.postPerks = postPerks
        .map((p) => String(p || '').trim())
        .filter(Boolean)
        .map((p) => p.slice(0, 120))
        .slice(0, 10);
    }
    if (Array.isArray(testimonials)) {
      $set.testimonials = testimonials
        .filter((x) => x && (x.name || x.text))
        .map((x) => ({
          name: String(x.name || '').slice(0, 100),
          text: String(x.text || '').slice(0, 500),
        }))
        .slice(0, 20);
    }
    if (Array.isArray(partners)) {
      $set.partners = partners
        .filter((u) => typeof u === 'string' && u)
        .slice(0, 20);
    }

    if (contact) {
      if (contact.phone !== undefined) $set['contact.phone'] = contact.phone;
      if (contact.email !== undefined) $set['contact.email'] = contact.email;
      if (contact.address !== undefined) $set['contact.address'] = contact.address;
      if (contact.mapUrl !== undefined) $set['contact.mapUrl'] = String(contact.mapUrl).slice(0, 500);
    }

    if (social) {
      if (social.facebook !== undefined) $set['social.facebook'] = social.facebook;
      if (social.instagram !== undefined) $set['social.instagram'] = social.instagram;
      if (social.youtube !== undefined) $set['social.youtube'] = social.youtube;
    }

    if (loan) {
      if (loan.minDownPercent !== undefined)
        $set['loan.minDownPercent'] = Number(loan.minDownPercent);
      if (loan.monthlyInterestRate !== undefined)
        $set['loan.monthlyInterestRate'] = Number(loan.monthlyInterestRate);
      if (Array.isArray(loan.termOptions)) {
        const terms = loan.termOptions
          .map(Number)
          .filter((n) => Number.isFinite(n) && n > 0);
        if (terms.length) $set['loan.termOptions'] = terms;
      }
    }

    if (creditPolicy) applyCreditPolicy(creditPolicy, $set);

    if (images) {
      if (images.maxWidth !== undefined) {
        const w = Number(images.maxWidth);
        if (Number.isFinite(w) && w > 0) $set['images.maxWidth'] = w;
      }
      const wm = images.watermark;
      if (wm) {
        if (wm.enabled !== undefined) $set['images.watermark.enabled'] = Boolean(wm.enabled);
        if (wm.text !== undefined)
          $set['images.watermark.text'] = String(wm.text).slice(0, 60);
        if (wm.position !== undefined) {
          const allowed = ['bottom-right', 'bottom-left', 'top-right', 'top-left', 'center'];
          if (allowed.includes(wm.position)) $set['images.watermark.position'] = wm.position;
        }
        if (wm.fontFamily !== undefined) {
          const fonts = ['Arial', 'Verdana', 'Impact', 'Georgia', 'Montserrat'];
          if (fonts.includes(wm.fontFamily)) $set['images.watermark.fontFamily'] = wm.fontFamily;
        }
        if (wm.fontSize !== undefined) {
          const fs = Number(wm.fontSize);
          if (Number.isFinite(fs) && fs > 0) $set['images.watermark.fontSize'] = fs;
        }
        if (wm.opacity !== undefined) {
          const op = Number(wm.opacity);
          if (Number.isFinite(op)) $set['images.watermark.opacity'] = Math.min(100, Math.max(0, op));
        }
        if (wm.color !== undefined) $set['images.watermark.color'] = String(wm.color).slice(0, 20);
        // The three brand overlays. Empty is meaningful — it is how a mark is
        // removed — so these are set whenever present, not only when truthy.
        for (const key of ['frameMark', 'logoMark', 'phoneMark', 'websiteMark']) {
          if (wm[key] !== undefined) {
            $set[`images.watermark.${key}`] = String(wm[key]).slice(0, 500);
          }
        }
      }
    }

    // Ensure the singleton exists, then update it.
    await Settings.getSingleton();
    const settings = await Settings.findOneAndUpdate(
      {},
      { $set },
      { new: true, runValidators: true }
    );

    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

module.exports = { getSettings, getSettingsFull, updateSettings };
