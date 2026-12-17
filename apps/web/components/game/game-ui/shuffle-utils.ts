// Paint the same back as CardBase once, with the long edge along the bend.
export const cardTexture = () => {
  const k = 3;
  const c = document.createElement('canvas');
  c.width = 180 * k;
  c.height = 120 * k;
  const g = c.getContext('2d')!;
  g.translate(90 * k, 60 * k);
  g.rotate(Math.PI / 2);
  g.scale(k, k);
  g.translate(-60, -90);
  g.fillStyle = '#fff';
  g.strokeStyle = '#9ca2ad';
  g.lineWidth = 1;
  g.beginPath();
  g.roundRect(0.5, 0.5, 119, 179, 11);
  g.fill();
  g.stroke();
  g.fillStyle = '#111';
  g.beginPath();
  g.roundRect(7, 7, 106, 166, 7);
  g.fill();
  g.translate(60, 90);
  g.save();
  g.rotate((30 * Math.PI) / 180);
  g.fillStyle = '#e3202b';
  g.beginPath();
  g.ellipse(0, 0, 40, 68, 0, 0, 2 * Math.PI);
  g.fill();
  g.restore();
  g.rotate((-22 * Math.PI) / 180);
  g.font = `italic 900 40px 'Arial Black','Helvetica Neue',Arial,sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = '#111';
  g.lineWidth = 5;
  g.strokeText('UNO', 0, 0);
  g.fillStyle = '#f7d109';
  g.fillText('UNO', 0, 0);
  return c;
};

// Smoothstep keeps the cut, flex, and final square continuous at each join.
export const phase = (time: number, start: number, end: number) => {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return t * t * (3 - 2 * t);
};
