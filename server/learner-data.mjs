export function learnerData(db,user,visibleCourses,now=Date.now()){
 const ids=new Set(visibleCourses.map(c=>c.id));
 const bookmarkedCourseIds=db.prepare('SELECT course_id FROM course_bookmarks WHERE user_id=? ORDER BY created_at DESC,course_id').all(user.id).map(r=>r.course_id).filter(id=>ids.has(id));
 const start=new Date(now);start.setUTCHours(0,0,0,0);start.setUTCDate(start.getUTCDate()-((start.getUTCDay()+6)%7));
 const end=new Date(start.getTime()+7*86400000);
 const completed=db.prepare('SELECT COUNT(*) n FROM completions WHERE user_id=? AND julianday(completed_at)>=julianday(?) AND julianday(completed_at)<julianday(?)').get(user.id,start.toISOString(),end.toISOString()).n;
 const target=db.prepare('SELECT weekly_lesson_goal FROM learner_preferences WHERE user_id=?').get(user.id)?.weekly_lesson_goal??5;
 return {bookmarkedCourseIds,weeklyGoal:{target,completed,weekStart:start.toISOString(),weekEnd:end.toISOString()}};
}
