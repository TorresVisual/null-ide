	.def	@feat.00;
	.scl	3;
	.type	0;
	.endef
	.globl	@feat.00
@feat.00 = 0
	.intel_syntax noprefix
	.file	"main.cpp"
	.def	"?pick@@YAHH@Z";
	.scl	2;
	.type	32;
	.endef
	.text
	.globl	"?pick@@YAHH@Z"                 # -- Begin function ?pick@@YAHH@Z
	.p2align	4
"?pick@@YAHH@Z":                        # @"?pick@@YAHH@Z"
.Lfunc_begin0:
	.cv_func_id 0
	.cv_file	1 "C:\\proj\\main.cpp" "A1131AB1D820EA5FDDA632297781DBF3" 1
	.cv_loc	0 1 9 0                         # main.cpp:9:0
.seh_proc "?pick@@YAHH@Z"
# %bb.0:
	sub	rsp, 56
	.seh_stackalloc 56
	.seh_endprologue
	mov	dword ptr [rsp + 48], ecx
.Ltmp0:
	.cv_loc	0 1 10 0                        # main.cpp:10:0
	mov	eax, dword ptr [rsp + 48]
                                        # kill: def $rax killed $eax
	mov	qword ptr [rsp + 40], rax       # 8-byte Spill
	sub	rax, 4
	ja	.LBB0_6
# %bb.8:
	mov	rcx, qword ptr [rsp + 40]       # 8-byte Reload
	lea	rax, [rip + .LJTI0_0]
	movsxd	rcx, dword ptr [rax + 4*rcx]
	add	rax, rcx
.Ltmp1:
	jmp	rax
.LBB0_1:
.Ltmp2:
	.cv_loc	0 1 11 0                        # main.cpp:11:0
	mov	dword ptr [rsp + 52], 11
	jmp	.LBB0_7
.LBB0_2:
	.cv_loc	0 1 12 0                        # main.cpp:12:0
	mov	dword ptr [rsp + 52], 23
	jmp	.LBB0_7
.LBB0_3:
	.cv_loc	0 1 13 0                        # main.cpp:13:0
	mov	dword ptr [rsp + 52], 37
	jmp	.LBB0_7
.LBB0_4:
	.cv_loc	0 1 14 0                        # main.cpp:14:0
	mov	dword ptr [rsp + 52], 41
	jmp	.LBB0_7
.LBB0_5:
	.cv_loc	0 1 15 0                        # main.cpp:15:0
	mov	dword ptr [rsp + 52], 53
	jmp	.LBB0_7
.LBB0_6:
	.cv_loc	0 1 16 0                        # main.cpp:16:0
	mov	ecx, dword ptr [rsp + 48]
	call	"?twice@@YAHH@Z"
	mov	dword ptr [rsp + 52], eax
.Ltmp3:
.LBB0_7:
	.cv_loc	0 1 18 0                        # main.cpp:18:0
	mov	eax, dword ptr [rsp + 52]
	.seh_startepilogue
	add	rsp, 56
	.seh_endepilogue
	ret
.Ltmp4:
.Lfunc_end0:
	.section	.rdata,"dr"
	.p2align	2, 0x0
.LJTI0_0:
	.long	.LBB0_1-.LJTI0_0
	.long	.LBB0_2-.LJTI0_0
	.long	.LBB0_3-.LJTI0_0
	.long	.LBB0_4-.LJTI0_0
	.long	.LBB0_5-.LJTI0_0
	.text
	.seh_endproc
                                        # -- End function
	.def	"?twice@@YAHH@Z";
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",discard,"?twice@@YAHH@Z"
	.globl	"?twice@@YAHH@Z"                # -- Begin function ?twice@@YAHH@Z
	.p2align	4
"?twice@@YAHH@Z":                       # @"?twice@@YAHH@Z"
.Lfunc_begin1:
	.cv_func_id 1
	.cv_file	2 "C:\\proj\\util.h" "901A57354AA80EC5B79A67FD01D0B91E" 1
	.cv_loc	1 2 1 0                         # util.h:1:0
.seh_proc "?twice@@YAHH@Z"
# %bb.0:
	push	rax
	.seh_stackalloc 8
	.seh_endprologue
	mov	dword ptr [rsp + 4], ecx
.Ltmp5:
	.cv_loc	1 2 2 0                         # util.h:2:0
	mov	eax, dword ptr [rsp + 4]
	add	eax, dword ptr [rsp + 4]
	.seh_startepilogue
	pop	rcx
	.seh_endepilogue
	ret
.Ltmp6:
.Lfunc_end1:
	.seh_endproc
                                        # -- End function
	.def	main;
	.scl	2;
	.type	32;
	.endef
	.text
	.globl	main                            # -- Begin function main
	.p2align	4
main:                                   # @main
.Lfunc_begin2:
	.cv_func_id 2
	.cv_loc	2 1 20 0                        # main.cpp:20:0
.seh_proc main
# %bb.0:
	sub	rsp, 72
	.seh_stackalloc 72
	.seh_endprologue
	mov	dword ptr [rsp + 68], 0
	mov	qword ptr [rsp + 56], rdx
	mov	dword ptr [rsp + 52], ecx
.Ltmp7:
	.cv_loc	2 1 21 0                        # main.cpp:21:0
	mov	dword ptr [rsp + 48], 0
.Ltmp8:
	.cv_loc	2 1 22 0                        # main.cpp:22:0
	mov	dword ptr [rsp + 44], 0
.LBB2_1:                                # =>This Inner Loop Header: Depth=1
	mov	eax, dword ptr [rsp + 44]
	cmp	eax, dword ptr [rsp + 52]
	jge	.LBB2_4
# %bb.2:                                #   in Loop: Header=BB2_1 Depth=1
.Ltmp9:
	.cv_loc	2 1 23 0                        # main.cpp:23:0
	mov	ecx, dword ptr [rsp + 44]
	call	"??$square@H@@YAHH@Z"
	mov	dword ptr [rsp + 40], eax       # 4-byte Spill
	mov	ecx, dword ptr [rsp + 44]
	call	"?pick@@YAHH@Z"
	mov	ecx, eax
	mov	eax, dword ptr [rsp + 40]       # 4-byte Reload
	add	eax, ecx
	add	eax, dword ptr [rsp + 48]
	mov	dword ptr [rsp + 48], eax
.Ltmp10:
# %bb.3:                                #   in Loop: Header=BB2_1 Depth=1
	.cv_loc	2 1 22 0                        # main.cpp:22:0
	mov	eax, dword ptr [rsp + 44]
	add	eax, 1
	mov	dword ptr [rsp + 44], eax
	jmp	.LBB2_1
.Ltmp11:
.LBB2_4:
	.cv_loc	2 1 25 0                        # main.cpp:25:0
	mov	edx, dword ptr [rsp + 48]
	lea	rcx, [rip + "??_C@_03PMGGPEJJ@?$CFd?6?$AA@"]
	call	printf
	.cv_loc	2 1 26 0                        # main.cpp:26:0
	mov	eax, dword ptr [rsp + 48]
	.seh_startepilogue
	add	rsp, 72
	.seh_endepilogue
	ret
.Ltmp12:
.Lfunc_end2:
	.seh_endproc
                                        # -- End function
	.def	"??$square@H@@YAHH@Z";
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",discard,"??$square@H@@YAHH@Z"
	.globl	"??$square@H@@YAHH@Z"           # -- Begin function ??$square@H@@YAHH@Z
	.p2align	4
"??$square@H@@YAHH@Z":                  # @"??$square@H@@YAHH@Z"
.Lfunc_begin3:
	.cv_func_id 3
	.cv_loc	3 1 5 0                         # main.cpp:5:0
.seh_proc "??$square@H@@YAHH@Z"
# %bb.0:
	push	rax
	.seh_stackalloc 8
	.seh_endprologue
	mov	dword ptr [rsp + 4], ecx
.Ltmp13:
	.cv_loc	3 1 6 0                         # main.cpp:6:0
	mov	eax, dword ptr [rsp + 4]
	imul	eax, dword ptr [rsp + 4]
	.seh_startepilogue
	pop	rcx
	.seh_endepilogue
	ret
.Ltmp14:
.Lfunc_end3:
	.seh_endproc
                                        # -- End function
	.def	printf;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",discard,printf
	.globl	printf                          # -- Begin function printf
	.p2align	4
printf:                                 # @printf
.Lfunc_begin4:
	.cv_func_id 4
	.cv_file	3 "C:\\Program Files (x86)\\Windows Kits\\10\\include\\10.0.26100.0\\ucrt\\stdio.h" "C1A1FBC43E7D45F0EA4AE539DDCFFB19" 1
	.cv_loc	4 3 956 0                       # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\stdio.h:956:0
.seh_proc printf
# %bb.0:
	sub	rsp, 88
	.seh_stackalloc 88
	.seh_endprologue
	mov	qword ptr [rsp + 120], r9
	mov	qword ptr [rsp + 112], r8
	mov	qword ptr [rsp + 104], rdx
	mov	rax, qword ptr [rip + __security_cookie]
	xor	rax, rsp
	mov	qword ptr [rsp + 80], rax
	mov	qword ptr [rsp + 64], rcx
	lea	rax, [rsp + 104]
.Ltmp15:
	.cv_loc	4 3 959 0                       # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\stdio.h:959:0
	mov	qword ptr [rsp + 72], rax
	.cv_loc	4 3 960 0                       # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\stdio.h:960:0
	mov	rax, qword ptr [rsp + 72]
	mov	qword ptr [rsp + 48], rax       # 8-byte Spill
	mov	rax, qword ptr [rsp + 64]
	mov	qword ptr [rsp + 40], rax       # 8-byte Spill
	mov	rax, qword ptr [rip + __imp___acrt_iob_func]
	mov	ecx, 1
	call	rax
	mov	rdx, qword ptr [rsp + 40]       # 8-byte Reload
	mov	r9, qword ptr [rsp + 48]        # 8-byte Reload
	mov	rcx, rax
	xor	eax, eax
	mov	r8d, eax
	call	_vfprintf_l
	mov	dword ptr [rsp + 60], eax
	.cv_loc	4 3 962 0                       # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\stdio.h:962:0
	mov	eax, dword ptr [rsp + 60]
	mov	dword ptr [rsp + 56], eax       # 4-byte Spill
	mov	rcx, qword ptr [rsp + 80]
	xor	rcx, rsp
	mov	rax, qword ptr [rip + __security_cookie]
	sub	rax, rcx
	jne	.LBB4_2
	jmp	.LBB4_1
.LBB4_2:
	mov	rcx, qword ptr [rsp + 80]
	xor	rcx, rsp
	call	__security_check_cookie
.LBB4_1:
	mov	eax, dword ptr [rsp + 56]       # 4-byte Reload
	.seh_startepilogue
	add	rsp, 88
	.seh_endepilogue
	ret
.Ltmp16:
.Lfunc_end4:
	.seh_endproc
                                        # -- End function
	.def	_vfprintf_l;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",discard,_vfprintf_l
	.globl	_vfprintf_l                     # -- Begin function _vfprintf_l
	.p2align	4
_vfprintf_l:                            # @_vfprintf_l
.Lfunc_begin5:
	.cv_func_id 5
	.cv_loc	5 3 644 0                       # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\stdio.h:644:0
.seh_proc _vfprintf_l
# %bb.0:
	sub	rsp, 104
	.seh_stackalloc 104
	.seh_endprologue
	mov	qword ptr [rsp + 96], r9
	mov	qword ptr [rsp + 88], r8
	mov	qword ptr [rsp + 80], rdx
	mov	qword ptr [rsp + 72], rcx
.Ltmp17:
	.cv_loc	5 3 645 0                       # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\stdio.h:645:0
	mov	rax, qword ptr [rsp + 96]
	mov	qword ptr [rsp + 64], rax       # 8-byte Spill
	mov	rax, qword ptr [rsp + 88]
	mov	qword ptr [rsp + 56], rax       # 8-byte Spill
	mov	rax, qword ptr [rsp + 80]
	mov	qword ptr [rsp + 48], rax       # 8-byte Spill
	mov	rax, qword ptr [rsp + 72]
	mov	qword ptr [rsp + 40], rax       # 8-byte Spill
	call	__local_stdio_printf_options
	mov	rdx, qword ptr [rsp + 40]       # 8-byte Reload
	mov	r8, qword ptr [rsp + 48]        # 8-byte Reload
	mov	r9, qword ptr [rsp + 56]        # 8-byte Reload
	mov	rcx, rax
	mov	rax, qword ptr [rsp + 64]       # 8-byte Reload
	mov	rcx, qword ptr [rcx]
	mov	qword ptr [rsp + 32], rax
	call	qword ptr [rip + __imp___stdio_common_vfprintf]
	nop
	.seh_startepilogue
	add	rsp, 104
	.seh_endepilogue
	ret
.Ltmp18:
.Lfunc_end5:
	.seh_endproc
                                        # -- End function
	.def	__local_stdio_printf_options;
	.scl	2;
	.type	32;
	.endef
	.section	.text,"xr",discard,__local_stdio_printf_options
	.globl	__local_stdio_printf_options    # -- Begin function __local_stdio_printf_options
	.p2align	4
__local_stdio_printf_options:           # @__local_stdio_printf_options
.Lfunc_begin6:
	.cv_func_id 6
# %bb.0:
	.cv_file	4 "C:\\Program Files (x86)\\Windows Kits\\10\\include\\10.0.26100.0\\ucrt\\corecrt_stdio_config.h" "DACF907BDA504AFB0B64F53A242BDAE6" 1
	.cv_loc	6 4 92 0                        # C:\Program Files (x86)\Windows Kits\10\include\10.0.26100.0\ucrt\corecrt_stdio_config.h:92:0
	lea	rax, [rip + "?_OptionsStorage@?1??__local_stdio_printf_options@@9@4_KA"]
	ret
.Ltmp19:
.Lfunc_end6:
                                        # -- End function
	.section	.rdata,"dr",discard,"??_C@_03PMGGPEJJ@?$CFd?6?$AA@"
	.globl	"??_C@_03PMGGPEJJ@?$CFd?6?$AA@" # @"??_C@_03PMGGPEJJ@?$CFd?6?$AA@"
"??_C@_03PMGGPEJJ@?$CFd?6?$AA@":
	.asciz	"%d\n"

	.section	.bss,"bw",discard,"?_OptionsStorage@?1??__local_stdio_printf_options@@9@4_KA"
	.globl	"?_OptionsStorage@?1??__local_stdio_printf_options@@9@4_KA" # @"?_OptionsStorage@?1??__local_stdio_printf_options@@9@4_KA"
	.p2align	3, 0x0
"?_OptionsStorage@?1??__local_stdio_printf_options@@9@4_KA":
	.quad	0                               # 0x0

	.section	.drectve,"yni"
	.ascii	" /DEFAULTLIB:msvcrtd.lib"
	.ascii	" /DEFAULTLIB:oldnames.lib"
	.ascii	" /FAILIFMISMATCH:\"_CRT_STDIO_ISO_WIDE_SPECIFIERS=0\""
