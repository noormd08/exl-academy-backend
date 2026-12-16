function convertSchema (schema) {
  if (Array.isArray(schema)) return schema.map(convertSchema)
  if (!schema || typeof schema !== 'object') return schema
  const converted = {}
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'type' && typeof value === 'string') {
      converted.type = ({
        OBJECT: 'object',
        ARRAY: 'array',
        STRING: 'string',
        INTEGER: 'integer',
        NUMBER: 'number',
        BOOLEAN: 'boolean'
      })[value] ?? value.toLowerCase()
    } else {
      converted[key] = convertSchema(value)
    }
  }
  return converted
}

module.exports = { convertSchema }
