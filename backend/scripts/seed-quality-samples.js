import dotenv from 'dotenv'
import mongoose from 'mongoose'
import User from '../src/models/User.js'
import Topic from '../src/models/Topic.js'

dotenv.config()

const hoursAgo = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000)

const sampleUsers = [
  {
    key: 'user-001',
    email: 'minha@example.com',
    displayName: 'Nguyễn Minh Anh',
    bio: 'Sinh viên năm 3 ngành CNTT, thích đặt câu hỏi để làm rõ khái niệm.',
  },
  {
    key: 'user-002',
    email: 'hung.tq@example.com',
    displayName: 'Trần Quốc Hùng',
    bio: 'Kỹ sư phần mềm có 2 năm kinh nghiệm, thường giải thích bằng ví dụ.',
  },
  {
    key: 'user-003',
    email: 'phuong.le@example.com',
    displayName: 'Lê Thị Phương',
    bio: 'Sinh viên năm 1, đang rèn cách viết và diễn đạt ý tưởng.',
  },
  {
    key: 'user-004',
    email: 'thang.pd@example.com',
    displayName: 'Phạm Đức Thắng',
    bio: 'Sinh viên năm 4, thích phân tích kỹ và chia sẻ kiến thức thực hành.',
  },
  {
    key: 'user-005',
    email: 'mai.vn@example.com',
    displayName: 'Vũ Ngọc Mai',
    bio: 'Người đi làm tự học, quan tâm đến cách áp dụng kiến thức vào thực tế.',
  },
]

const topics = [
  {
    key: 'calculus',
    title: 'Giải tích 1: Giới hạn và liên tục',
    description: 'Tìm hiểu giới hạn, định nghĩa epsilon–delta và tính liên tục. Phiên học gợi ý khoảng 30 phút; sau đó hãy viết lại điều bạn hiểu và phần còn chưa rõ.',
    category: 'Toán học',
    tags: ['Giải tích', 'Đại học', 'Toán'],
    prerequisites: 'Hiểu hàm số và cách đọc đồ thị.',
    windowHours: 72,
    createdByKey: 'user-001',
    createdAt: hoursAgo(36),
    resources: [
      {
        type: 'link',
        label: 'Khan Academy: Giới hạn và tính liên tục',
        url: 'https://www.khanacademy.org/math/calculus-1/cs1-limits-intro',
      },
    ],
  },
  {
    key: 'python',
    title: 'Python cơ bản: List và Dictionary',
    description: 'So sánh list và dictionary, cách khởi tạo và các phương thức thường dùng. Phiên học gợi ý khoảng 25 phút; hãy kèm một ví dụ tự viết.',
    category: 'Lập trình',
    tags: ['Python', 'Lập trình', 'Người mới bắt đầu'],
    prerequisites: 'Biết cú pháp Python cơ bản: biến, if/else và vòng lặp.',
    windowHours: 72,
    createdByKey: 'user-005',
    createdAt: hoursAgo(30),
    resources: [
      {
        type: 'link',
        label: 'Tài liệu Python: Data Structures',
        url: 'https://docs.python.org/3/tutorial/datastructures.html',
      },
    ],
  },
  {
    key: 'feynman',
    title: 'Kỹ thuật Feynman: Học bằng cách dạy',
    description: 'Thử giải thích một khái niệm bằng lời đơn giản, ghi lại chỗ còn vướng, quay lại tài liệu rồi viết lại rõ ràng hơn. Phiên học gợi ý khoảng 20 phút.',
    category: 'Kỹ năng học tập',
    tags: ['Kỹ năng mềm', 'Phương pháp học', 'Feynman'],
    prerequisites: 'Không yêu cầu kiến thức trước.',
    windowHours: 48,
    createdByKey: 'user-002',
    createdAt: hoursAgo(20),
    resources: [
      {
        type: 'link',
        label: 'Feynman Technique: tài liệu hướng dẫn học tập',
        url: 'https://www.k-state.edu/aac/success-tools/collection/Feynman_Technique.pdf',
      },
    ],
  },
]

const submissions = [
  {
    topicKey: 'calculus',
    authorKey: 'user-001',
    likeCount: 18,
    hoursAgo: 22,
    timeSpentSeconds: 1800,
    understood: 'Giới hạn của hàm f(x) khi x tiến tới a là giá trị mà f(x) tiến gần đến khi x ngày càng gần a; giá trị này không nhất thiết bằng f(a). Mình hình dung như đứng trên trục x và bước dần về phía a: giá trị của hàm cũng tiến gần đến một số nào đó.\n\nMột tính chất mình nhớ là giới hạn của tổng bằng tổng các giới hạn. Quy tắc tương tự áp dụng cho tích và thương khi mẫu số giới hạn khác 0.',
    notUnderstood: 'Định nghĩa epsilon–delta vẫn khá trừu tượng. Mình chưa hiểu vì sao cần định nghĩa chặt chẽ như vậy khi có thể dùng cách nói trực quan là “tiến gần”. Có ai giải thích thêm bằng một ví dụ cụ thể không?',
    resources: [
      {
        type: 'link',
        label: 'Khan Academy: Giới hạn và tính liên tục',
        url: 'https://www.khanacademy.org/math/calculus-1/cs1-limits-intro',
      },
    ],
    comments: [
      {
        authorKey: 'user-002',
        content: 'Cách bạn hình dung bước dần về phía a rất trực quan. Epsilon–delta giúp nói chính xác “gần” là bao nhiêu: mình chọn sai số đầu ra epsilon, rồi tìm một khoảng delta quanh a để mọi x trong khoảng đó cho kết quả nằm trong sai số đã chọn.',
      },
      {
        authorKey: 'user-003',
        content: 'Cảm ơn bạn đã viết dễ hiểu. Bạn có thể giải thích thêm về giới hạn một bên được không?',
        replies: [
          {
            authorKey: 'user-001',
            content: 'Giới hạn trái xét x tiến tới a với x < a; giới hạn phải xét x > a. Giới hạn hai bên tồn tại khi cả hai giới hạn một bên đều tồn tại và bằng nhau.',
          },
        ],
      },
    ],
  },
  {
    topicKey: 'calculus',
    authorKey: 'user-002',
    likeCount: 12,
    hoursAgo: 20,
    timeSpentSeconds: 1500,
    understood: 'Epsilon là sai số cho phép ở đầu ra, còn delta là khoảng cách tương ứng ở đầu vào. Nói đơn giản: nếu muốn f(x) lệch khỏi giới hạn không quá epsilon, mình cần chọn x đủ gần a, trong một khoảng delta.\n\nHàm liên tục tại a khi giới hạn của f(x) lúc x tiến đến a bằng f(a), nghĩa là tại điểm đó không có bước nhảy hay khoảng đứt.',
    notUnderstood: 'Mình hiểu ý tưởng của định lý giá trị trung gian (Bolzano), nhưng chưa tự chứng minh được. Cần luyện thêm cách trình bày lập luận.',
    comments: [],
  },
  {
    topicKey: 'calculus',
    authorKey: 'user-003',
    likeCount: 5,
    hoursAgo: 18,
    timeSpentSeconds: 1200,
    understood: 'Giới hạn mô tả giá trị mà f(x) tiến gần đến khi x gần a. Hàm liên tục tại a nếu giới hạn đó bằng giá trị của hàm tại a.',
    notUnderstood: 'Mình vẫn hay nhầm giới hạn trái với giới hạn phải. Khi nào giới hạn hai bên tồn tại, và khi nào thì không?',
    comments: [],
  },
  {
    topicKey: 'python',
    authorKey: 'user-005',
    likeCount: 22,
    hoursAgo: 14,
    timeSpentSeconds: 1500,
    understood: 'List là danh sách có thứ tự, có thể chứa nhiều kiểu dữ liệu và cho phép phần tử trùng lặp. Mình dùng list khi cần giữ thứ tự các mục.\n\nDictionary lưu dữ liệu theo cặp key–value. Key phải duy nhất và hashable; mình dùng dict khi muốn tra cứu nhanh theo tên hoặc mã. Ví dụ lưu điểm: {"Nguyễn Minh Anh": 9.5, "Trần Quốc Hùng": 8.0}.',
    notUnderstood: 'Dict comprehension như {k: v for k, v in ...} vẫn còn lạ với mình. Khi nào nên dùng cách này thay cho vòng for thông thường?',
    comments: [
      {
        authorKey: 'user-004',
        content: 'Ví dụ quản lý điểm khá dễ hình dung. Dict comprehension hợp khi muốn tạo dict từ một iterable trong một biểu thức ngắn. Ví dụ: {student: score * 1.1 for student, score in grades.items() if score > 7}.',
      },
      {
        authorKey: 'user-001',
        content: 'Bài này hay. Trước đây mình dùng hai list song song để quản lý điểm nên việc tra cứu khá bất tiện.',
      },
    ],
  },
  {
    topicKey: 'python',
    authorKey: 'user-004',
    likeCount: 16,
    hoursAgo: 12,
    timeSpentSeconds: 1800,
    understood: 'List có thứ tự, thay đổi được và cho phép phần tử trùng. Một số thao tác hay dùng là append, extend, pop, sort, index và slicing.\n\nDictionary lưu cặp key–value; trong Python 3.7 trở lên, thứ tự thêm phần tử được giữ lại. Key cần hashable.\n\nNếu dữ liệu được tra theo tên thì mình dùng dict; nếu chủ yếu là một dãy cần giữ thứ tự thì mình dùng list.',
    notUnderstood: 'Mình muốn hiểu sâu hơn vì sao phép kiểm tra in thường có độ phức tạp trung bình O(1) với dict nhưng O(n) với list, và hash table hoạt động thế nào.',
    comments: [],
  },
  {
    topicKey: 'feynman',
    authorKey: 'user-002',
    likeCount: 30,
    hoursAgo: 6,
    timeSpentSeconds: 1200,
    understood: 'Mình tóm tắt kỹ thuật Feynman thành bốn bước: chọn một chủ đề; giải thích bằng lời đơn giản như đang dạy cho người mới; đánh dấu chỗ bị vướng rồi quay lại tài liệu để lấp khoảng trống; cuối cùng viết lại ngắn gọn và dùng ví dụ hoặc phép so sánh.\n\nVới mình, lúc không giải thích được là dấu hiệu cho biết phần nào cần học thêm, chứ không phải thất bại.',
    notUnderstood: 'Mình chưa biết áp dụng cách này ra sao với ý tưởng toán học trừu tượng như epsilon–delta, vì không phải khái niệm nào cũng có phép so sánh đơn giản.',
    comments: [],
  },
]

function createComment(commentSpec, usersByKey, createdAt) {
  return {
    userId: usersByKey[commentSpec.authorKey]._id,
    content: commentSpec.content,
    reactions: { like: [], dislike: [] },
    createdAt,
    subcomments: (commentSpec.replies || []).map((reply) => ({
      userId: usersByKey[reply.authorKey]._id,
      content: reply.content,
      reactions: { like: [], dislike: [] },
      createdAt: new Date(createdAt.getTime() + 60 * 60 * 1000),
      subcomments: [],
    })),
  }
}

async function run() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set.')
  await mongoose.connect(process.env.MONGODB_URI)

  try {
    const usersByKey = {}
    for (const sampleUser of sampleUsers) {
      usersByKey[sampleUser.key] = await User.findOneAndUpdate(
        { email: sampleUser.email },
        {
          $setOnInsert: {
            email: sampleUser.email,
            displayName: sampleUser.displayName,
            bio: sampleUser.bio,
            role: 'learner',
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
    }

    const topicsByKey = {}
    for (const sampleTopic of topics) {
      const createdBy = usersByKey[sampleTopic.createdByKey]._id
      topicsByKey[sampleTopic.key] = await Topic.findOneAndUpdate(
        { title: sampleTopic.title },
        {
          $setOnInsert: {
            title: sampleTopic.title,
            description: sampleTopic.description,
            category: sampleTopic.category,
            tags: sampleTopic.tags,
            prerequisites: sampleTopic.prerequisites,
            windowHours: sampleTopic.windowHours,
            status: 'open',
            proposalReason: 'Chủ đề học mẫu cho cộng đồng',
            createdBy,
            resources: sampleTopic.resources,
            Participation: [],
            submissions: [],
            createdAt: sampleTopic.createdAt,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
    }

    let addedSubmissions = 0
    let addedComments = 0
    let addedReplies = 0
    let addedParticipants = 0

    for (const sampleSubmission of submissions) {
      const topic = topicsByKey[sampleSubmission.topicKey]
      const author = usersByKey[sampleSubmission.authorKey]
      const alreadyAdded = topic.submissions.some(
        (submission) =>
          String(submission.userId) === String(author._id)
          && submission.understood === sampleSubmission.understood,
      )
      if (alreadyAdded) continue

      const otherSampleUsers = sampleUsers
        .map((sampleUser) => usersByKey[sampleUser.key])
        .filter((sampleUser) => String(sampleUser._id) !== String(author._id))
      const likeCount = Math.min(otherSampleUsers.length, Math.max(1, Math.ceil(sampleSubmission.likeCount / 6)))
      const rotation = sampleSubmission.likeCount % otherSampleUsers.length
      const likedBy = [...otherSampleUsers.slice(rotation), ...otherSampleUsers.slice(0, rotation)].slice(0, likeCount)
      const submittedAt = hoursAgo(sampleSubmission.hoursAgo)
      const commentAt = hoursAgo(Math.max(0, sampleSubmission.hoursAgo - 2))
      const comments = sampleSubmission.comments.map((comment) => createComment(comment, usersByKey, commentAt))

      topic.submissions.push({
        userId: author._id,
        understood: sampleSubmission.understood,
        notUnderstood: sampleSubmission.notUnderstood,
        isAnonymous: false,
        timeSpentSeconds: sampleSubmission.timeSpentSeconds,
        status: 'approved',
        reactions: { like: likedBy.map((user) => user._id), dislike: [] },
        resources: sampleSubmission.resources || [],
        comments,
        createdAt: submittedAt,
        updatedAt: submittedAt,
      })
      addedSubmissions += 1
      addedComments += comments.length
      addedReplies += comments.reduce((count, comment) => count + comment.subcomments.length, 0)

      if (!topic.Participation.some((item) => String(item.userId) === String(author._id))) {
        topic.Participation.push({ userId: author._id, startedAt: hoursAgo(sampleSubmission.hoursAgo + 1) })
        addedParticipants += 1
      }
      await topic.save()
    }

    console.log('Quality sample data imported:', {
      sampleUsers: sampleUsers.length,
      sampleTopics: topics.length,
      addedSubmissions,
      addedComments,
      addedReplies,
      addedParticipants,
      likeCountsScaledToAvailableSampleUsers: true,
    })
  } finally {
    await mongoose.disconnect()
  }
}

run().catch((error) => {
  console.error('Quality sample import failed:', error)
  process.exitCode = 1
})
