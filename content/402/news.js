// What the News page shows for Semester 402: the topics the university has
// covered so far, and the subject news a student can tick off.
//
// Every topic carries a kind, because the class covers a subject twice: once as
// a lecture and once as a clinical round. The kind comes from where the material
// sits in the Drive, not from the title: a lecture has a sheet and a theoretical
// recording, a clinical round has its recording under the subject's OSCE records
// and, where the class has one, a clinical sheet.
//
// Both lists are plain data so a later admin screen can write the same shape.
// `telegramUrl` is optional: when a lecture's audio is posted to Telegram, that
// link shows as an extra chip beside the Drive recording.

window.newsDataBySemester ??= {};
window.newsDataBySemester["402"] = {
  semester: "402",
  subjects: [
    { id: "med402-1", title: "Medicine 402-1" },
    { id: "med402-2", title: "Medicine 402-2" },
    { id: "sur402-1", title: "Surgery 402-1" },
    { id: "sur402-2", title: "Surgery 402-2" },
    { id: "ped402", title: "Pediatrics 402" },
    { id: "gyna402", title: "Gynecology & Obstetrics 402" },
    { id: "rad402", title: "Radiology 402" }
  ],
  topics: [
    {
      id: "402-neuro-1-hemiplegia",
      kind: "lecture",
      lectureId: "402-med402-2-012",
      subjectId: "med402-2",
      title: "Introduction & hemiplegia",
      note: "Neurology · lecture 1 · notes by Dr Hoopoe",
      sheetUrl: "https://drive.google.com/file/d/13rvr8kp6L8BMEQuk_NEcZ1t_m97jNwJu/view",
      audioUrl: "https://drive.google.com/file/d/1DTl-bTdj_p3k4DotHA2OagBE7-kHplSZ/view"
    },
    {
      id: "402-sur-1-thyroid-1",
      kind: "lecture",
      lectureId: "402-sur402-1-007",
      subjectId: "sur402-1",
      title: "Thyroid, part 1",
      note: "Surgery · lecture 1 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/1WsOifJbXGje9fnNlUbVI5uvwJkXqN7MS/edit",
      audioUrl: "https://drive.google.com/file/d/1XiAdoaPkhUl4ejw1guTIAIVO_og3PJ-O/view"
    },
    {
      id: "402-sur-1-thyroid-2",
      kind: "lecture",
      lectureId: "402-sur-1-thyroid-2",
      subjectId: "sur402-1",
      title: "Thyroid, part 2 & parathyroid",
      note: "Surgery · lecture 2 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/16yB6iyb4J4mYYyfQdAoViGsAfmAE9ewX/edit",
      audioUrl: "https://drive.google.com/file/d/1VdI1XwFdFIPxf9Jfy6WVY9W0U-UGPf8R/view"
    },
    {
      id: "402-sur-1-breast",
      kind: "lecture",
      lectureId: "402-sur402-1-003",
      subjectId: "sur402-1",
      title: "Diseases of the breast",
      note: "Surgery · lecture 3 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/12EOefG1URIk3AW1VdBToNiOCKzfVnJPp/edit",
      audioUrl: "https://drive.google.com/file/d/1fUZpFE4JMih2MoHmSKnL4vS1qRXR0sPP/view"
    },
    {
      id: "402-gyn-1-anatomy",
      kind: "lecture",
      lectureId: "402-gyna402-001",
      subjectId: "gyna402",
      title: "Anatomy of the female genital tract",
      note: "Gynecology · lecture 1 · PowerPoint",
      sheetUrl: "https://drive.google.com/file/d/1_Ebh11MckKws6YAJX9AeeDaX_YWC2Nzj/view",
      audioUrl: "https://drive.google.com/file/d/1u1bMCaGnXBiW5tb6180Mn0WMvhKKa4XA/view"
    },
    {
      id: "402-gyn-2-early-bleeding",
      kind: "lecture",
      lectureId: "402-gyn-2-early-bleeding",
      subjectId: "gyna402",
      title: "Bleeding in early pregnancy",
      note: "Gynecology · lecture 2 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/16qCIK_XtFGZhMMfZbotBonMUnb84ebOz/view",
      audioUrl: "https://drive.google.com/file/d/1-xrPnPAmWkcgBmoRPa0wqWthVC4x8ex5/view"
    },
    {
      id: "402-gyn-3-ectopic",
      kind: "lecture",
      lectureId: "402-gyna402-013",
      subjectId: "gyna402",
      title: "Ectopic pregnancy",
      note: "Gynecology · lecture 3 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1__MDeCkyROG5ucsRugDyLOdWe7ovMwFJ/view",
      audioUrl: "https://drive.google.com/file/d/1GWXg0zUrt6D-b1mnHdAvc17P2l8M6_wA/view"
    },
    {
      id: "402-gyn-4-mole",
      kind: "lecture",
      lectureId: "402-gyna402-007",
      subjectId: "gyna402",
      title: "Gestational trophoblastic disease & vesicular mole",
      note: "Gynecology · lecture 4 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1o7mX9_vqJj5zsTT-BhxjcTB1MFiudK5-/view",
      audioUrl: "https://drive.google.com/file/d/19DLX-zedY4lv7htQiQVkEcsd5eQLPToO/view"
    },
    {
      id: "402-gyn-5-antepartum",
      kind: "lecture",
      lectureId: "402-gyna402-009",
      subjectId: "gyna402",
      title: "Antepartum hemorrhage",
      note: "Gynecology · lecture 5 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1ipEu4jEZyE-GXJp3eN-s9_ZbJqyM-la5/view",
      audioUrl: "https://drive.google.com/file/d/1r2el6Fy6kfyJXDPo2hvbiZEHuoPFLj-r/view"
    },
    {
      id: "402-gyn-6-amenorrhea",
      kind: "lecture",
      lectureId: "402-gyna402-008",
      subjectId: "gyna402",
      title: "Amenorrhea",
      note: "Gynecology · lecture 6 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1pEfyf14TwLiBEkyiVICmdWIb1pEOjzR3/view",
      audioUrl: "https://drive.google.com/file/d/1NT5RJQFG_eRbQUVUUHHodaKLinz7b937/view"
    },
    {
      id: "402-pad-1-development",
      kind: "lecture",
      lectureId: "402-pad-1-development",
      subjectId: "ped402",
      title: "Normal child development",
      note: "Pediatrics · lecture 1 · Lissauer pp 37–46",
      sheetUrl: "https://drive.google.com/file/d/1JHZUqMw8mPbgZsXo77mDFYsfAqAWu7-T/view",
      audioUrl: "https://drive.google.com/file/d/1ME4n9d1JYUcYw5ABuLcf_e3250y38PC7/view"
    },
    {
      id: "402-pad-2-growth-curves",
      kind: "lecture",
      lectureId: "402-ped402-010",
      subjectId: "ped402",
      title: "Normal growth & growth curves",
      note: "Pediatrics · lecture 2 · Lissauer pp 198–202, 546–555",
      sheetUrl: "https://drive.google.com/file/d/1dMXsGWe7H32gtmzyGyd96pam5_zzYNct/view",
      audioUrl: "https://drive.google.com/file/d/1tRAKaviPtrqKpqJeIe7Dc6ViIqyIDVOB/view"
    },
    {
      id: "402-pad-3-growth-disorders",
      kind: "lecture",
      lectureId: "402-pad-3-growth-disorders",
      subjectId: "ped402",
      title: "Growth disorders in children",
      note: "Pediatrics · lecture 3 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1bqSHuIpfUyeVY7vHnwFLo0lrJLaCITNE/view",
      audioUrl: "https://drive.google.com/file/d/1kVvdBQxYDC77we6JOCECo8-xED0RivMV/view"
    },
    {
      id: "402-pad-4-puberty",
      kind: "lecture",
      lectureId: "402-pad-4-puberty",
      subjectId: "ped402",
      title: "Growth & puberty",
      note: "Pediatrics · lecture 4 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1grPkqwN0wQ0Nf4PJl26UKmkk8bEb0crm/view",
      audioUrl: "https://drive.google.com/file/d/1QfH4QDLbmgqeeEtipEKXIHhO89AGTiAS/view"
    },
    {
      id: "402-pad-5-nutrition",
      kind: "lecture",
      lectureId: "402-pad-5-nutrition",
      subjectId: "ped402",
      title: "Infant feeding & nutrition",
      note: "Pediatrics · lecture 5 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1LvrQg_9ZDi4vs7GuT3FoNcxvxTTJShQx/view",
      audioUrl: "https://drive.google.com/file/d/1NY5CKt5N18lR4eIo9zB10wXtqk1m0ZnT/view"
    },
    {
      id: "402-pad-6-rickets",
      kind: "lecture",
      lectureId: "402-ped402-018",
      subjectId: "ped402",
      title: "Rickets",
      note: "Pediatrics · lecture 6 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1BGqawI3yNf1f2VnKRzWB1I0DE7ufNbhT/view",
      audioUrl: "https://drive.google.com/file/d/1_PGOzrJnSGK5e7OTqTbOyxmPJjO65Pu0/view"
    },
    {
      id: "402-endo-1-acromegaly",
      kind: "lecture",
      lectureId: "402-med402-1-021",
      subjectId: "med402-1",
      title: "Acromegaly",
      note: "Endocrinology · lecture 1 · lecture PDF",
      sheetUrl: "https://drive.google.com/file/d/1RkQHonYsUPasWuc6cazmB_ZSIQu-NPq4/view",
      audioUrl: "https://drive.google.com/file/d/1Pp3JN8k0GhFf_A7OyxO2lF9CDZQ_iQJZ/view"
    },
    {
      id: "402-endo-2-prolactin",
      kind: "lecture",
      lectureId: "402-med402-1-010",
      subjectId: "med402-1",
      title: "Hyperprolactinemia",
      note: "Endocrinology · lecture 2 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/1bo_QR3es5vqSQ5qzkzcWGmk4fvKN2FLx/edit",
      audioUrl: "https://drive.google.com/file/d/1SpBtb409MGzPU00B_FWsual-wZQSlJPf/view"
    },
    {
      id: "402-endo-3-siadh",
      kind: "lecture",
      lectureId: "402-med402-1-020",
      subjectId: "med402-1",
      title: "SIADH",
      note: "Endocrinology · lecture 3 · lecture PDF",
      sheetUrl: "https://drive.google.com/file/d/1qrWg3Ctbq4ZQFnkv4odc5nhAB6lXk64m/view",
      audioUrl: "https://drive.google.com/file/d/1VjXfuxw3jeLY-G7dUpPTYsDoqeAkpsnZ/view"
    },
    {
      id: "402-endo-4-diabetes-insipidus",
      kind: "lecture",
      lectureId: "402-med402-1-008",
      subjectId: "med402-1",
      title: "Diabetes insipidus",
      note: "Endocrinology · lecture 3 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/1AGuFx1C3QGZ3K6_4HRr3gS_DTN1RYvjp/edit",
      audioUrl: "https://drive.google.com/file/d/1VjXfuxw3jeLY-G7dUpPTYsDoqeAkpsnZ/view"
    },
    {
      id: "402-clin-endo-acromegaly",
      kind: "clinical",
      lectureId: "402-clin-endo-acromegaly",
      subjectId: "med402-1",
      title: "Clinical round 1: acromegaly",
      note: "Endocrinology · clinical round · recording",
      sheetUrl: "https://drive.google.com/drive/folders/13G5Zub_qA0b4R2cHoYKJ27FSoafRIciR",
      sheetLabel: "OSCE folder",
      audioUrl: "https://drive.google.com/file/d/1WFimFwhMjbBlAwCLCCE1VODRRP0Fft6f/view"
    },
    {
      id: "402-clin-neuro-intro",
      kind: "clinical",
      lectureId: "402-clin-neuro-intro",
      subjectId: "med402-2",
      title: "Clinical round 1: introduction",
      note: "Neurology · clinical round with Dr Mohamed Saker",
      sheetUrl: "https://drive.google.com/drive/folders/1NQwYYR2hWQYhMXS9kZP07NzspvG2CmFx",
      sheetLabel: "OSCE folder",
      audioUrl: "https://drive.google.com/file/d/1J6WZU53LBZassnpHFDEdiCdIVr_JKEq6/view"
    },
    {
      id: "402-clin-neuro-mse",
      kind: "clinical",
      lectureId: "402-clin-neuro-mse",
      subjectId: "med402-2",
      title: "Clinical round 2: mental status",
      note: "Neurology · clinical round",
      sheetUrl: "https://drive.google.com/drive/folders/1NQwYYR2hWQYhMXS9kZP07NzspvG2CmFx",
      sheetLabel: "OSCE folder",
      audioUrl: "https://drive.google.com/file/d/1kLtKS-F56hlw4Uxr-ZQF9OUMCpBexXyC/view"
    },
    {
      id: "402-clin-pad-general-sheet",
      kind: "clinical",
      lectureId: "402-clin-pad-general-sheet",
      subjectId: "ped402",
      title: "General sheet round with Dr Mena",
      note: "Pediatrics · clinical round · sheet and examination",
      sheetUrl: "https://drive.google.com/file/d/1O3ceF8paRVditYlQqSOQhyCI1sE2diln/view",
      sheetLabel: "Clinical sheet",
      audioUrl: "https://drive.google.com/file/d/114OZsb16ug6x-gN86AAnqjl1ccfIyhPD/view"
    },
    {
      id: "402-clin-gyn-round-1",
      kind: "clinical",
      lectureId: "402-gyna402-018",
      subjectId: "gyna402",
      title: "Clinical round 1: history and examination",
      note: "Gynecology · clinical round · obstetric history and examination",
      sheetUrl: "https://docs.google.com/presentation/d/1pukHolRtl4zkowhUxOveUj06ZdPFoPI_/edit",
      sheetLabel: "Clinical sheet",
      audioUrl: "https://drive.google.com/file/d/15GCxVWsIR2Pd5SK588nrRtNHdqPZCl78/view"
    }
  ],
  items: [
    {
      id: "402-news-main-drive",
      title: "The 402 Drive is the source for every lecture",
      body: "Sheets, recordings and notes, filed by subject. If a lecture is not here, it has not been posted.",
      linkUrl: "https://drive.google.com/drive/folders/1jhmlR5OYqgniS6A0STmVxHKMox4zi6ej",
      linkLabel: "Open the Drive"
    },
    {
      id: "402-news-recordings",
      title: "Every lecture's recording is filed by subject",
      body: "Theoretical records, one folder per subject, named by lecture.",
      linkUrl: "https://drive.google.com/drive/folders/1TNfraOfkVLGafx0L7kTFy9UnH6AlqKkA",
      linkLabel: "Open the records"
    },
    {
      id: "402-news-incision",
      title: "Incision Academy coursework counts for marks",
      body: "SUR 402-1 carries 3 marks and GYN 402 carries 5. Finish the required content at 70% or more, with your full four-part name and ID correct.",
      linkUrl: "https://academy.incision.care",
      linkLabel: "Open Incision Academy"
    },
    {
      id: "402-news-department-books",
      title: "Department books for 402 are on the Drive",
      body: "One book per subject, plus the department's own 2026 GYN book.",
      linkUrl: "https://drive.google.com/drive/folders/1v4Yih3RkeUm8ZdHnkWi6TX_hOj22TtLU",
      linkLabel: "Open the books"
    },
    {
      id: "402-news-mcq-training",
      title: "MCQ training folder is open",
      body: "Past papers and training sets, kept apart from the lecture folders.",
      linkUrl: "https://drive.google.com/drive/folders/1VGQdQQOZB5SRGMArOOnx54hjh_lQXYE2",
      linkLabel: "Open MCQ training"
    }
  ]
};
