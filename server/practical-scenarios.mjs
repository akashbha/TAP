export const rubricVersion = 'fff-preparation/1';
export const skills = [
  { key: 'orientation', label: 'Part orientation', hint: 'Match the face touching the plate to the setup drawing.' },
  { key: 'material', label: 'Material selection', hint: 'Use the material specified on the job ticket.' },
  { key: 'support', label: 'Support placement', hint: 'Check which region the prepared layer preview flags as unsupported.' },
  { key: 'profile', label: 'Slicer profile', hint: 'Match both the installed nozzle diameter and the requested layer height.' }
];
const variants = [
  { id: 'stand', name: 'Sample display stand', faces: ['Long back', 'Narrow end', 'Sloped front'], face: 0,
    material: 'PLA', region: 'Rear ledge', alternative: 'Front face', nozzle: '0.4', layer: '0.20' },
  { id: 'tray', name: 'Stacking parts tray', faces: ['Side wall', 'Broad base', 'Top rim'], face: 1,
    material: 'PETG', region: 'Pull tab', alternative: 'Tray floor', nozzle: '0.6', layer: '0.28' },
  { id: 'guide', name: 'Cable-routing guide', faces: ['Hook tip', 'Outer edge', 'Mounting pad'], face: 2,
    material: 'PLA', region: 'Guide lip', alternative: 'Mounting face', nozzle: '0.4', layer: '0.16' }
];
export const variantCount = variants.length;
export function scenarioFor(index) {
  const part = variants[index % variants.length];
  const profiles = [
    ['0.4', '0.20'], ['0.4', '0.16'], ['0.6', '0.28']
  ].map(([nozzle, layer]) => ({ key: nozzle + '/' + layer, label: nozzle + ' mm nozzle · ' + layer + ' mm layers' }));
  const sections = [
    { prompt: 'Place the part on the build plate.', options: part.faces.map((label, i) => ({key: String(i), label})),
      answer: String(part.face), reason: 'The setup drawing specifies the ' + part.faces[part.face].toLowerCase() + ' as the contact face.' },
    { prompt: 'Load a roll for this order.', options: ['PETG', 'PLA', 'TPU'].map(key => ({key,label:key})),
      answer: part.material, reason: 'The job specifies ' + part.material + ' for this prototype.' },
    { prompt: 'Paint supports in the flagged region.', options: ['None', part.alternative, part.region].map(label => ({key:label,label})),
      answer: part.region, reason: 'The supplied layer inspection flags only the ' + part.region.toLowerCase() + ' for support.' },
    { prompt: 'Choose the matching slicer preset.', options: profiles, answer: part.nozzle + '/' + part.layer,
      reason: 'The installed nozzle is ' + part.nozzle + ' mm and the ticket requires ' + part.layer + ' mm layers.' }
  ];
  return {
    variantId: part.id, name: part.name, version: rubricVersion,
    specs: { face: part.faces[part.face], material: part.material, support: part.region, nozzle: part.nozzle, layer: part.layer },
    steps: skills.map((skill, i) => ({ ...sections[i], ...skill }))
  };
}
