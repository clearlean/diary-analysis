// Types are documented here for reference, used via JSDoc in JS files

/**
 * @typedef {Object} Proposition
 * @property {string} id
 * @property {string} text
 * @property {number} confirmedCount
 * @property {string[]} relatedDiaryIds
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {Object} DiaryExperience
 * @property {string} description
 * @property {string} emotion
 */

/**
 * @typedef {Object} PropositionCandidate
 * @property {string} text
 * @property {"new"|"reinforce"|"conflict"} type
 * @property {string|null} relatedPropositionId
 * @property {string} reasoning
 */

/**
 * @typedef {Object} AnalysisResult
 * @property {DiaryExperience[]} experiences
 * @property {PropositionCandidate[]} propositions
 * @property {string[]} clarifyingQuestions
 * @property {string} overallInsight
 */

/**
 * @typedef {Object} DiaryEntry
 * @property {string} id
 * @property {string} content
 * @property {AnalysisResult|null} analysis
 * @property {AnalysisResult|null} refinedAnalysis
 * @property {string[]} approvedPropositionIds
 * @property {string} createdAt
 */

export {};
