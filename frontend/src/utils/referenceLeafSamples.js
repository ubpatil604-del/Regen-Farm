// Generates deterministic Bengal Gram compound-leaf PNG specimens in-browser
// so operators can test the full multipart upload -> Supabase Storage -> OpenCV pipeline
// without needing a field camera photo on hand.

export const REFERENCE_LEAF_SAMPLES = [
  {
    id: 'healthy',
    filename: 'gadag_bengalgram_healthy_sample.png',
    labelKey: 'disease.sampleHealthy',
    expectedClass: 'Healthy',
  },
  {
    id: 'fusarium_wilt',
    filename: 'gadag_bengalgram_fusarium_wilt_sample.png',
    labelKey: 'disease.sampleFusarium',
    expectedClass: 'Fusarium Wilt',
  },
  {
    id: 'ascochyta_blight',
    filename: 'gadag_bengalgram_ascochyta_blight_sample.png',
    labelKey: 'disease.sampleAscochyta',
    expectedClass: 'Ascochyta Blight',
  },
  {
    id: 'dry_root_rot',
    filename: 'gadag_bengalgram_dry_root_rot_sample.png',
    labelKey: 'disease.sampleDryRootRot',
    expectedClass: 'Dry Root Rot',
  },
];

function drawLeaflet(ctx, cx, cy, rx, ry, angleRad, fillStyle, veinStyle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fillStyle;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-rx * 0.8, 0);
  ctx.lineTo(rx * 0.8, 0);
  ctx.strokeStyle = veinStyle;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

export function createReferenceLeafFile(sampleId) {
  const meta =
    REFERENCE_LEAF_SAMPLES.find((item) => item.id === sampleId) ||
    REFERENCE_LEAF_SAMPLES[0];

  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 280;
  const ctx = canvas.getContext('2d');

  // Neutral white paper backdrop (excluded by HSV ROI filter)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 280, 280);

  // Central rachis stem
  ctx.beginPath();
  ctx.moveTo(140, 250);
  ctx.lineTo(140, 38);
  ctx.strokeStyle =
    sampleId === 'dry_root_rot'
      ? 'rgb(105, 58, 28)'
      : sampleId === 'fusarium_wilt'
      ? 'rgb(195, 185, 45)'
      : 'rgb(35, 130, 42)';
  ctx.lineWidth = 4;
  ctx.stroke();

  const pairs = [
    { y: 215, dx: 42 },
    { y: 180, dx: 46 },
    { y: 145, dx: 46 },
    { y: 110, dx: 42 },
    { y: 76, dx: 34 },
  ];

  pairs.forEach(({ y, dx }, idx) => {
    let fill = 'rgb(45, 165, 50)';
    let vein = 'rgb(30, 125, 38)';

    if (sampleId === 'fusarium_wilt') {
      fill = idx <= 3 ? 'rgb(232, 212, 42)' : 'rgb(165, 198, 45)';
      vein = 'rgb(185, 165, 32)';
    } else if (sampleId === 'dry_root_rot') {
      fill = idx % 2 === 0 ? 'rgb(122, 68, 34)' : 'rgb(98, 52, 26)';
      vein = 'rgb(75, 38, 18)';
    }

    drawLeaflet(ctx, 140 - dx, y, 28, 13, -0.35, fill, vein);
    drawLeaflet(ctx, 140 + dx, y, 28, 13, 0.35, fill, vein);
  });

  // Terminal leaflet
  let tipFill = 'rgb(45, 165, 50)';
  let tipVein = 'rgb(30, 125, 38)';
  if (sampleId === 'fusarium_wilt') {
    tipFill = 'rgb(225, 208, 44)';
    tipVein = 'rgb(185, 165, 32)';
  } else if (sampleId === 'dry_root_rot') {
    tipFill = 'rgb(112, 60, 30)';
    tipVein = 'rgb(75, 38, 18)';
  }
  drawLeaflet(ctx, 140, 36, 14, 24, 0, tipFill, tipVein);

  // Discrete necrotic concentric lesions for Ascochyta Blight
  if (sampleId === 'ascochyta_blight') {
    const spots = [
      [98, 212, 10],
      [182, 180, 11],
      [94, 144, 12],
      [186, 145, 10],
      [98, 110, 11],
      [174, 76, 9],
      [140, 38, 8],
    ];
    spots.forEach(([sx, sy, r]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(125, 70, 35)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(3, r * 0.45), 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(72, 40, 22)';
      ctx.fill();
    });
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Unable to generate sample PNG image.'));
        return;
      }
      const file = new File([blob], meta.filename, { type: 'image/png' });
      resolve({ file, meta });
    }, 'image/png');
  });
}

export function createNonBengalGramSampleFile() {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 280;
  const ctx = canvas.getContext('2d');

  // Neutral white paper backdrop with a large green single broad leaf (Mango/Cotton style)
  // to verify the backend rejects other green crops, not just non-plant blue graphics.
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 280, 280);

  ctx.save();
  ctx.translate(140, 140);
  ctx.rotate(-0.25);

  ctx.beginPath();
  ctx.ellipse(0, 0, 52, 108, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(42, 145, 42)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 118);
  ctx.lineTo(0, -98);
  ctx.strokeStyle = 'rgb(30, 105, 30)';
  ctx.lineWidth = 3;
  ctx.stroke();

  [-60, -25, 10, 45, 78].forEach((vy) => {
    ctx.beginPath();
    ctx.moveTo(0, vy);
    ctx.lineTo(-34, vy - 18);
    ctx.moveTo(0, vy);
    ctx.lineTo(34, vy - 18);
    ctx.strokeStyle = 'rgb(30, 105, 30)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });

  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Unable to generate non-Bengal-gram test PNG image.'));
        return;
      }
      const file = new File([blob], 'other_crop_broad_leaf_sample.png', {
        type: 'image/png',
      });
      resolve({ file });
    }, 'image/png');
  });
}
