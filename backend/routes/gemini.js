
const express = require('express')
const router  = express.Router()

function getZoneFallback(zone) {
  const level = zone.priorityScore >= 7 ? 'CRITICAL' : zone.priorityScore >= 5 ? 'HIGH' : 'MEDIUM'
  return {
    situationSummary: `${zone.name} is a ${level.toLowerCase()} disaster zone with severity ${zone.severity}/10 affecting ${(zone.peopleAffected||0).toLocaleString()} people. Immediate ${zone.requiredSkill} response is required to prevent further casualties and ensure survivor safety.`,
    immediateActions: [
      `Deploy ${zone.requiredSkill} teams to ${zone.name} immediately`,
      `Establish emergency communication center at nearest safe location`,
      `Begin evacuation of most vulnerable populations first`
    ],
    suppliesNeeded: [
      zone.requiredSkill === 'medical' ? 'Medical kits and medicines' : 'Rescue equipment and ropes',
      'Emergency food and water — 3 day supply',
      'Temporary shelter materials and tents' 
    ],
    riskLevel: level,
    timeToAct: level === 'CRITICAL' ? 'Immediate — within 30 minutes' : 'Urgent — within 2 hours',
    volunteerAdequacy: `Current volunteer assignment needs review for ${(zone.peopleAffected||0).toLocaleString()} affected people. Additional ${zone.requiredSkill} volunteers strongly recommended.`,
    prediction: `Without immediate intervention at ${zone.name}, the situation could escalate significantly within 6 hours, potentially doubling the number of people at risk.`
  }
}

function getReportFallback(zones, assignments) {
  const totalAffected = (zones||[]).reduce((s, z) => s + (z.peopleAffected || 0), 0)
  const sorted = [...(zones||[])].sort((a, b) => (b.priorityScore||0) - (a.priorityScore||0))
  const topZone = sorted[0] || {}
  const hasCritical = (zones||[]).some(z => (z.priorityScore||0) >= 7)
  return {
    overallStatus: hasCritical ? 'CRITICAL' : 'HIGH',
    executiveSummary: `Active disaster response operation covering ${(zones||[]).length} zones with ${totalAffected.toLocaleString()} total people affected. ${(assignments||[]).length} volunteer assignments are currently active. Immediate coordination required across all zones to minimize casualties.`,
    topPriority: topZone.name ? `${topZone.name} — highest priority score of ${(topZone.priorityScore||0).toFixed(2)} with ${(topZone.peopleAffected||0).toLocaleString()} people affected` : 'No zones available',
    resourceGaps: [
      'Additional medical volunteers needed for high-severity zones',
      'Food and water supplies need replenishment in flood areas',
      'Communication infrastructure needs reinforcement in remote zones'
    ],
    immediateRecommendations: [
      'Prioritize rescue operations in zones with severity 8 and above',
      'Coordinate with local NGOs for additional volunteer support',
      'Set up emergency supply distribution centers at safe locations',
      'Establish real-time communication between all zone commanders'
    ],
    coordinationNotes: `All ${(zones||[]).length} zone commanders should maintain hourly check-ins with headquarters. Resource sharing between nearby zones is recommended to optimize response efficiency.`,
    nextSixHours: `Expect situation to remain ${hasCritical ? 'critical' : 'serious'} for the next 6 hours. Weather conditions may affect rescue operations. Maintain reserve volunteer capacity of at least 20% for emergency response.`,
    successMetrics: [
      'All critical zones have assigned volunteers within 1 hour',
      'All affected people reached within 4 hours',
      'Zero volunteer idle time in active disaster zones'
    ]
  }
}

// Try Gemini, always fallback on any error
async function tryGemini(prompt, apiKey) {
  if (!apiKey) throw new Error('No API key')
  const { GoogleGenerativeAI } = require('@google/generative-ai')
  const genAI = new GoogleGenerativeAI(apiKey)
  const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })
  
  // Wait 2 seconds to avoid rate limits
  await new Promise(r => setTimeout(r, 2000))
  
  const result = await model.generateContent(prompt)
  const text = result.response.text().trim().replace(/```json|```/g, '').trim()
  return JSON.parse(text)
}

router.post('/zone-insight', async (req, res) => {
  const { zone } = req.body
  try {
    const parsed = await tryGemini(`
You are a disaster response expert. Analyze this zone and respond ONLY in raw JSON with no markdown:
Zone: ${zone.name}, Severity: ${zone.severity}/10, People: ${zone.peopleAffected}, Skill: ${zone.requiredSkill}, Priority: ${(zone.priorityScore||0).toFixed(2)}
JSON format: {"situationSummary":"...","immediateActions":["...","...","..."],"suppliesNeeded":["...","...","..."],"riskLevel":"CRITICAL or HIGH or MEDIUM or LOW","timeToAct":"...","volunteerAdequacy":"...","prediction":"..."}
`, process.env.GEMINI_API_KEY)
    res.json({ success: true, insight: parsed, source: 'gemini' })
  } catch (err) {
    console.log('Gemini failed, using fallback:', err.message)
    res.json({ success: true, insight: getZoneFallback(zone), source: 'fallback' })
  } 
})
 
router.post('/situation-report', async (req, res) => {
  const { zones, volunteers, assignments } = req.body
  try {
    const zSummary = (zones||[]).map(z => `${z.name}: sev ${z.severity}/10, ${z.peopleAffected} affected`).join('; ')
    const parsed = await tryGemini(`
You are a disaster commander. Analyze this situation and respond ONLY in raw JSON with no markdown:
Zones: ${zSummary}
Assignments: ${(assignments||[]).length} active
JSON format: {"overallStatus":"CRITICAL or HIGH or MODERATE or STABLE","executiveSummary":"...","topPriority":"...","resourceGaps":["...","...","..."],"immediateRecommendations":["...","...","...","..."],"coordinationNotes":"...","nextSixHours":"...","successMetrics":["...","...","..."]}
`, process.env.GEMINI_API_KEY)
    res.json({ success: true, report: parsed, generatedAt: new Date(), source: 'gemini' })
  } catch (err) {
    console.log('Gemini failed, using fallback:', err.message)
    res.json({ success: true, report: getReportFallback(zones, assignments), generatedAt: new Date(), source: 'fallback' })
  }
})

router.post('/resource-plan', async (req, res) => {
  const { zone } = req.body
  res.json({
    success: true,
    plan: {
      food:      { quantity: `${Math.ceil((zone.peopleAffected||100)/3)} meal packs`, type: 'Ready-to-eat meals', priority: 'high' },
      water:     { quantity: `${(zone.peopleAffected||100) * 3} liters`, priority: 'high' },
      medicine:  { quantity: `${Math.ceil((zone.peopleAffected||100)/10)} kits`, items: ['First aid', 'ORS packets', 'Bandages'], priority: 'high' },
      shelter:   { tents: `${Math.ceil((zone.peopleAffected||100)/5)}`, blankets: `${zone.peopleAffected||100}`, priority: 'medium' },
      equipment: ['Emergency generators', 'Communication radios', 'Search lights'],
      estimatedCost: `₹${((zone.peopleAffected||100) * 500).toLocaleString()} approx`,
      deploymentTime: (zone.severity||5) >= 8 ? 'Within 2 hours' : 'Within 6 hours'
    },
    zoneName: zone.name,
    source: 'calculated'
  })
})

module.exports = router