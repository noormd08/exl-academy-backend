const { listCopilotModels } = require('../actions/shared/copilot')

async function main () {
  const models = await listCopilotModels()
  console.log('Models available to the authenticated Copilot account:')
  for (const model of models) {
    if (typeof model?.id === 'string') console.log(`- ${model.id}`)
  }
  if (!models.length) console.log('(none reported)')
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
