-- بيانات أوبسيدين الحالية. شغّله بعد schema.sql
insert into departments (name, sort) values
 ('Hardware Engineering', 1), ('Embedded Development', 2), ('Educational', 3), ('Access X', 4)
on conflict (name) do nothing;

insert into members (name, department_id, role, work_days, current_work)
select m.name, d.id, m.role, m.days::int[], m.cur from (values
 ('جرجس', 'Access X', 'قائد القسم', '{0,1,2,6}', ''),
 ('فارس', 'Educational', 'قائد القسم', '{}', ''),
 ('رندا', 'Educational', 'عضو', '{}', ''),
 ('زياد', 'Educational', 'عضو', '{}', ''),
 ('محمد عبدالرازق', 'Embedded Development', 'قائد القسم', '{0,1,2,3,4,5,6}', ''),
 ('حسام', 'Embedded Development', 'عضو', '{0,1,2,6}', 'شغال حاليا علي انه يطور ف التوصيله وبعدين هيكمل ف السوفت'),
 ('مها', 'Embedded Development', 'عضو', '{}', ''),
 ('هدى', 'Embedded Development', 'عضو', '{}', ''),
 ('محمد أشرف', 'Hardware Engineering', 'قائد القسم', '{}', ''),
 ('هدير', 'Hardware Engineering', 'عضو', '{}', ''),
 ('يوسف', 'Hardware Engineering', 'عضو', '{}', '')
) as m(name, dept, role, days, cur)
join departments d on d.name = m.dept
where not exists (select 1 from members x where x.name = m.name);

-- القائد لكل عضو = قائد قسمه
update members m set leader_id = l.id
from members l
where l.department_id = m.department_id and l.role = 'قائد القسم' and m.role <> 'قائد القسم' and m.leader_id is null;

-- الحضور والملاحظات المسجلة
insert into entries (member_id, kind, value, text, occurred_on)
select m.id, e.kind, e.val, e.txt, e.d::date from (values
 ('جرجس', 'attendance_present', 0, '', '2026-11-28'),
 ('جرجس', 'note', -1, 'غياب من يوم الاحد ليوم السبت مرض', '2026-12-02'),
 ('حسام', 'attendance_present', 0, '', '2026-11-29'),
 ('حسام', 'attendance_present', 0, '', '2026-11-30'),
 ('حسام', 'attendance_present', 0, '', '2026-12-01'),
 ('حسام', 'meeting_present', 0, '', '2026-12-02'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-11-28'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-11-29'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-11-30'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-01'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-02'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-03'),
 ('محمد عبدالرازق', 'attendance_present', 0, '', '2026-12-04'),
 ('محمد عبدالرازق', 'meeting_present', 0, '', '2026-12-02'),
 ('حسام', 'review', 0, 'تقييم 2026-12 من أوبسيدين: مهام 75، اجتماعات 100، حضور 75، رأي القائد 60، تعاون 60 = 74%', '2026-12-04'),
 ('محمد عبدالرازق', 'review', 0, 'تقييم 2026-12 من أوبسيدين: مهام 100، اجتماعات 100، حضور 100، رأي القائد 85، تعاون 80', '2026-12-04')
) as e(name, kind, val, txt, d)
join members m on m.name = e.name;

insert into areas (name, metric, sort) values
 ('الفريق والأقسام', 'نسبة الأعضاء الماشيين كويس', 1),
 ('المحتوى والسوشيال', 'عدد الريلز في الشهر', 2),
 ('الشراكات والرعاة', 'عدد الرعاة النشطين', 3),
 ('المعدات والمصاريف', 'الميزانية المتبقية', 4),
 ('تطوير نفسي كقائد', 'ساعات تعلم في الأسبوع', 5);
