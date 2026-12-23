import mongoose from 'mongoose'

const { Schema } = mongoose

const draftSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    topicId: { type: Schema.Types.ObjectId, ref: 'Topic', required: true },
    understood: { type: String, default: '' },
    notUnderstood: { type: String, default: '' },
    isAnonymous: { type: Boolean, default: false },
    timeSpentSeconds: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true, collection: 'learning_drafts' },
)

draftSchema.index({ userId: 1, topicId: 1 }, { unique: true })

const Draft = mongoose.models.Draft || mongoose.model('Draft', draftSchema)

export default Draft
