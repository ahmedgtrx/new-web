// What the News page shows for Semester 402: the topics the university has
// covered so far (with the lecture sheet and the lecture recording) and the
// subject news a student can tick off.
//
// Both lists are plain data so a later admin screen can write the same shape.
// `telegramUrl` is optional: when a lecture's audio is posted to Telegram, that
// link shows as an extra chip beside the Drive recording.

window.newsDataBySemester ??= {};
window.newsDataBySemester["402"] = {
  semester: "402",
  topics: [
    {
      id: "402-neuro-1-hemiplegia",
      title: "Introduction & hemiplegia",
      note: "Neurology · lecture 1 · notes by Dr Hoopoe",
      sheetUrl: "https://drive.google.com/file/d/13rvr8kp6L8BMEQuk_NEcZ1t_m97jNwJu/view",
      audioUrl: "https://drive.google.com/file/d/1DTl-bTdj_p3k4DotHA2OagBE7-kHplSZ/view"
    },
    {
      id: "402-sur-1-thyroid-1",
      title: "Thyroid, part 1",
      note: "Surgery · lecture 1 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/1WsOifJbXGje9fnNlUbVI5uvwJkXqN7MS/edit",
      audioUrl: "https://drive.google.com/file/d/1XiAdoaPkhUl4ejw1guTIAIVO_og3PJ-O/view"
    },
    {
      id: "402-sur-1-thyroid-2",
      title: "Thyroid, part 2 & parathyroid",
      note: "Surgery · lecture 2 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/16yB6iyb4J4mYYyfQdAoViGsAfmAE9ewX/edit",
      audioUrl: "https://drive.google.com/file/d/1VdI1XwFdFIPxf9Jfy6WVY9W0U-UGPf8R/view"
    },
    {
      id: "402-sur-1-breast",
      title: "Diseases of the breast",
      note: "Surgery · lecture 3 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/12EOefG1URIk3AW1VdBToNiOCKzfVnJPp/edit",
      audioUrl: "https://drive.google.com/file/d/1fUZpFE4JMih2MoHmSKnL4vS1qRXR0sPP/view"
    },
    {
      id: "402-gyn-1-anatomy",
      title: "Anatomy of the female genital tract",
      note: "Gynecology · lecture 1 · PowerPoint",
      sheetUrl: "https://drive.google.com/file/d/1_Ebh11MckKws6YAJX9AeeDaX_YWC2Nzj/view",
      audioUrl: "https://drive.google.com/file/d/1u1bMCaGnXBiW5tb6180Mn0WMvhKKa4XA/view"
    },
    {
      id: "402-gyn-2-early-bleeding",
      title: "Bleeding in early pregnancy",
      note: "Gynecology · lecture 2 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/16qCIK_XtFGZhMMfZbotBonMUnb84ebOz/view",
      audioUrl: "https://drive.google.com/file/d/1-xrPnPAmWkcgBmoRPa0wqWthVC4x8ex5/view"
    },
    {
      id: "402-gyn-3-ectopic",
      title: "Ectopic pregnancy",
      note: "Gynecology · lecture 3 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1__MDeCkyROG5ucsRugDyLOdWe7ovMwFJ/view",
      audioUrl: "https://drive.google.com/file/d/1GWXg0zUrt6D-b1mnHdAvc17P2l8M6_wA/view"
    },
    {
      id: "402-gyn-4-mole",
      title: "Gestational trophoblastic disease & vesicular mole",
      note: "Gynecology · lecture 4 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1o7mX9_vqJj5zsTT-BhxjcTB1MFiudK5-/view",
      audioUrl: "https://drive.google.com/file/d/19DLX-zedY4lv7htQiQVkEcsd5eQLPToO/view"
    },
    {
      id: "402-gyn-5-antepartum",
      title: "Antepartum hemorrhage",
      note: "Gynecology · lecture 5 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1ipEu4jEZyE-GXJp3eN-s9_ZbJqyM-la5/view",
      audioUrl: "https://drive.google.com/file/d/1r2el6Fy6kfyJXDPo2hvbiZEHuoPFLj-r/view"
    },
    {
      id: "402-gyn-6-amenorrhea",
      title: "Amenorrhea",
      note: "Gynecology · lecture 6 · Kasr Al Ainy book",
      sheetUrl: "https://drive.google.com/file/d/1pEfyf14TwLiBEkyiVICmdWIb1pEOjzR3/view",
      audioUrl: "https://drive.google.com/file/d/1NT5RJQFG_eRbQUVUUHHodaKLinz7b937/view"
    },
    {
      id: "402-pad-1-development",
      title: "Normal child development",
      note: "Pediatrics · lecture 1 · Lissauer pp 37–46",
      sheetUrl: "https://drive.google.com/file/d/1JHZUqMw8mPbgZsXo77mDFYsfAqAWu7-T/view",
      audioUrl: "https://drive.google.com/file/d/1ME4n9d1JYUcYw5ABuLcf_e3250y38PC7/view"
    },
    {
      id: "402-pad-2-growth-curves",
      title: "Normal growth & growth curves",
      note: "Pediatrics · lecture 2 · Lissauer pp 198–202, 546–555",
      sheetUrl: "https://drive.google.com/file/d/1dMXsGWe7H32gtmzyGyd96pam5_zzYNct/view",
      audioUrl: "https://drive.google.com/file/d/1tRAKaviPtrqKpqJeIe7Dc6ViIqyIDVOB/view"
    },
    {
      id: "402-pad-3-growth-disorders",
      title: "Growth disorders in children",
      note: "Pediatrics · lecture 3 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1bqSHuIpfUyeVY7vHnwFLo0lrJLaCITNE/view",
      audioUrl: "https://drive.google.com/file/d/1kVvdBQxYDC77we6JOCECo8-xED0RivMV/view"
    },
    {
      id: "402-pad-4-puberty",
      title: "Growth & puberty",
      note: "Pediatrics · lecture 4 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1grPkqwN0wQ0Nf4PJl26UKmkk8bEb0crm/view",
      audioUrl: "https://drive.google.com/file/d/1QfH4QDLbmgqeeEtipEKXIHhO89AGTiAS/view"
    },
    {
      id: "402-pad-5-nutrition",
      title: "Infant feeding & nutrition",
      note: "Pediatrics · lecture 5 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1LvrQg_9ZDi4vs7GuT3FoNcxvxTTJShQx/view",
      audioUrl: "https://drive.google.com/file/d/1NY5CKt5N18lR4eIo9zB10wXtqk1m0ZnT/view"
    },
    {
      id: "402-pad-6-rickets",
      title: "Rickets",
      note: "Pediatrics · lecture 6 · Lissauer",
      sheetUrl: "https://drive.google.com/file/d/1BGqawI3yNf1f2VnKRzWB1I0DE7ufNbhT/view",
      audioUrl: "https://drive.google.com/file/d/1_PGOzrJnSGK5e7OTqTbOyxmPJjO65Pu0/view"
    },
    {
      id: "402-endo-1-acromegaly",
      title: "Acromegaly",
      note: "Endocrinology · lecture 1 · lecture PDF",
      sheetUrl: "https://drive.google.com/file/d/1RkQHonYsUPasWuc6cazmB_ZSIQu-NPq4/view",
      audioUrl: "https://drive.google.com/file/d/1Pp3JN8k0GhFf_A7OyxO2lF9CDZQ_iQJZ/view"
    },
    {
      id: "402-endo-2-prolactin",
      title: "Hyperprolactinemia",
      note: "Endocrinology · lecture 2 · lecture slides",
      sheetUrl: "https://docs.google.com/presentation/d/1bo_QR3es5vqSQ5qzkzcWGmk4fvKN2FLx/edit",
      audioUrl: "https://drive.google.com/file/d/1SpBtb409MGzPU00B_FWsual-wZQSlJPf/view"
    },
    {
      id: "402-endo-3-siadh",
      title: "SIADH & diabetes insipidus",
      note: "Endocrinology · lecture 3 · lecture PDF and slides",
      sheetUrl: "https://drive.google.com/file/d/1qrWg3Ctbq4ZQFnkv4odc5nhAB6lXk64m/view",
      audioUrl: "https://drive.google.com/file/d/1VjXfuxw3jeLY-G7dUpPTYsDoqeAkpsnZ/view"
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
